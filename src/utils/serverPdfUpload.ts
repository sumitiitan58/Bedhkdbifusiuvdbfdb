import {
  getDownloadURL,
  ref,
  uploadBytes,
  uploadBytesResumable,
  type UploadMetadata,
} from 'firebase/storage';
import {
  onValue,
  ref as rtdbRef,
  remove as rtdbRemove,
  set as rtdbSet,
} from 'firebase/database';
import { auth, rtdb, storage, storageBucketName } from '../firebase/config';
import { saveMaterial } from '../services/firestoreService';
import type { MockTestRecord, StudyMaterialRecord, TestQuestionRecord } from '../types';
import {
  assertFirestoreMetadataOnlyPdfPayload,
  buildFirebasePdfStoragePath,
  formatFirebaseStorageUploadError,
} from './pdfStorageHelpers';

export const MATERIALS_UPDATED_EVENT = 'prepskm:materials-updated';
export const MATERIALS_DELETED_EVENT = 'prepskm:materials-deleted';

export const MAX_SERVER_PDF_BYTES = 50 * 1024 * 1024; // 50 MB

export interface ServerPdfUploadResult {
  material: StudyMaterialRecord;
  fileUrl: string;
  storagePath: string;
  fileSizeBytes: number;
  storageBackend: 'firebase-storage';
  syncedToFirebase: boolean;
  firebaseQuotaWarning: boolean;
}

/**
 * Tracks whether the optional Express `/api/materials/catalog` endpoint exists on the current host.
 * On static/serverless hosts (Netlify, Vercel, Firebase Hosting), this flips to `false` on the first
 * 404/405/HTML response so we never spam 404s or fail PDF uploads.
 */
let serverCatalogAvailable: boolean | null = null;

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /quota\s+limit\s+exceeded|quota\s+exceeded|resource[-_ ]exhausted/i.test(msg);
}

function isStorageAuthOrConfigError(err: unknown): boolean {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  return (
    code === 'storage/unauthorized' ||
    code === 'storage/unauthenticated' ||
    code === 'storage/bucket-not-found' ||
    code === 'storage/project-not-found' ||
    code === 'storage/quota-exceeded'
  );
}

async function getAdminBearerToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with your authorized Admin Gmail account before uploading PDFs.');
  }
  return user.getIdToken();
}

function dispatchMaterialUpdated(material: StudyMaterialRecord): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(MATERIALS_UPDATED_EVENT, {
      detail: { material },
    })
  );
}

export function dispatchMaterialDeleted(materialId: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent(MATERIALS_DELETED_EVENT, {
      detail: { materialId },
    })
  );
}

function runResumableStorageUpload(params: {
  file: File;
  storagePath: string;
  metadata: UploadMetadata;
  onProgress?: (percent: number) => void;
  stallTimeoutMs: number;
}): Promise<{ downloadUrl: string; storagePath: string }> {
  const { file, storagePath, metadata, onProgress, stallTimeoutMs } = params;
  const fileRef = ref(storage, storagePath);

  return new Promise((resolve, reject) => {
    let settled = false;
    let lastBytes = 0;

    const task = uploadBytesResumable(fileRef, file, metadata);

    const resetStallTimer = () => {
      window.clearTimeout(stallTimer);
      stallTimer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            task.cancel();
          } catch {
            // ignore cancel error
          }
          reject(
            new Error(
              `Firebase Cloud Storage upload stalled on bucket "${storageBucketName}".`
            )
          );
        }
      }, stallTimeoutMs);
    };

    let stallTimer = window.setTimeout(() => {
      if (!settled && lastBytes === 0) {
        settled = true;
        try {
          task.cancel();
        } catch {
          // ignore
        }
        reject(
          new Error(
            `Firebase Cloud Storage did not respond in time on bucket "${storageBucketName}".`
          )
        );
      }
    }, stallTimeoutMs);

    task.on(
      'state_changed',
      (snap) => {
        if (snap.bytesTransferred > lastBytes) {
          lastBytes = snap.bytesTransferred;
          resetStallTimer();
        }
        if (snap.totalBytes > 0) {
          const pct = Math.max(
            5,
            Math.min(85, Math.round((snap.bytesTransferred / snap.totalBytes) * 85))
          );
          onProgress?.(pct);
        }
      },
      (err) => {
        if (!settled) {
          settled = true;
          window.clearTimeout(stallTimer);
          reject(err);
        }
      },
      async () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(stallTimer);
        try {
          onProgress?.(88);
          const downloadUrl = await getDownloadURL(task.snapshot.ref);
          resolve({ downloadUrl, storagePath });
        } catch (err) {
          reject(err);
        }
      }
    );
  });
}

/**
 * Uploads a PDF binary directly to Firebase Cloud Storage (`materials/<subject>/<chapter>/<id>_<name>.pdf`)
 * on bucket `gen-lang-client-0125433687.firebasestorage.app` and returns its permanent public HTTPS download URL.
 *
 * Uses `uploadBytesResumable` for live progress and automatically falls back to direct `uploadBytes`
 * if a browser extension or network proxy blocks resumable upload headers.
 * Never calls `/api/materials/upload-pdf` (which 404s on static hosts) and never embeds PDF bytes into Firestore.
 */
export async function uploadPdfToFirebaseStorage(params: {
  file: File;
  subjectId: string;
  chapterId: string;
  materialId: string;
  title?: string;
  onProgress?: (percent: number) => void;
  stallTimeoutMs?: number;
}): Promise<{ downloadUrl: string; storagePath: string }> {
  const {
    file,
    subjectId,
    chapterId,
    materialId,
    title,
    onProgress,
    stallTimeoutMs = 15_000,
  } = params;

  const storagePath = buildFirebasePdfStoragePath({
    subjectId,
    chapterId,
    materialId,
    fileName: file.name,
  });

  const metadata: UploadMetadata = {
    contentType: 'application/pdf',
    cacheControl: 'public, max-age=31536000',
    customMetadata: {
      materialId: materialId.slice(0, 128),
      subjectId: subjectId.slice(0, 128),
      chapterId: chapterId.slice(0, 128),
      ...(title ? { title: title.slice(0, 180) } : {}),
    },
  };

  try {
    return await runResumableStorageUpload({
      file,
      storagePath,
      metadata,
      onProgress,
      stallTimeoutMs,
    });
  } catch (resumableErr) {
    // Permission / bucket / quota errors won't be fixed by retrying with uploadBytes — surface immediately
    if (isStorageAuthOrConfigError(resumableErr)) {
      throw new Error(formatFirebaseStorageUploadError(resumableErr, storageBucketName));
    }

    // Retry once with simple single-request `uploadBytes` (bypasses proxies blocking resumable headers)
    try {
      onProgress?.(35);
      const fileRef = ref(storage, storagePath);
      const snap = await uploadBytes(fileRef, file, metadata);
      onProgress?.(88);
      const downloadUrl = await getDownloadURL(snap.ref);
      return { downloadUrl, storagePath };
    } catch (directErr) {
      throw new Error(formatFirebaseStorageUploadError(directErr, storageBucketName));
    }
  }
}

async function mirrorCatalogMetadataIfAvailable(
  metadataRecord: Omit<StudyMaterialRecord, 'createdAt' | 'updatedAt' | 'createdAtIso'>,
  idToken: string
): Promise<StudyMaterialRecord | null> {
  if (serverCatalogAvailable === false) return null;

  try {
    const res = await fetch('/api/materials/catalog', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(metadataRecord),
    });

    if (res.status === 404 || res.status === 405) {
      serverCatalogAvailable = false;
      return null;
    }

    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) {
      serverCatalogAvailable = false;
      return null;
    }

    const json = (await res.json()) as { ok?: boolean; material?: StudyMaterialRecord };
    serverCatalogAvailable = true;
    return json.ok && json.material ? json.material : null;
  } catch {
    serverCatalogAvailable = false;
    return null;
  }
}

function sanitizeRtdbKey(id: string): string {
  return id.replace(/[.#$/\[\]]/g, '_').slice(0, 128);
}

const RTDB_MATERIALS_PATH = 'materials_v2';

async function saveMaterialMetadataToRtdb(material: StudyMaterialRecord): Promise<boolean> {
  if (!rtdb || !material.id) return false;
  try {
    const cleanPayload: Record<string, unknown> = {
      id: material.id,
      ...(material.serialCode ? { serialCode: material.serialCode } : {}),
      title: material.title,
      subjectId: material.subjectId,
      chapterId: material.chapterId,
      sectionName: material.sectionName || 'General',
      resourceType: material.resourceType,
      mediaType: material.mediaType,
      cohorts: Array.isArray(material.cohorts) ? material.cohorts : [],
      fileUrl: material.fileUrl,
      storagePath: material.storagePath || '',
      fileName: material.fileName || '',
      fileSizeBytes: material.fileSizeBytes ?? 0,
      mimeType: material.mimeType || 'application/pdf',
      description: material.description || '',
      uploadedBy: material.uploadedBy || '',
      createdAtIso: material.createdAtIso || new Date().toISOString(),
      updatedAtIso: new Date().toISOString(),
    };
    await rtdbSet(
      rtdbRef(rtdb, `${RTDB_MATERIALS_PATH}/${sanitizeRtdbKey(material.id)}`),
      cleanPayload
    );
    return true;
  } catch (err) {
    console.warn('[Prepskm] RTDB material metadata sync skipped:', err);
    return false;
  }
}

async function deleteMaterialMetadataFromRtdb(materialId: string): Promise<void> {
  if (!rtdb || !materialId) return;
  const key = sanitizeRtdbKey(materialId);
  try {
    await Promise.allSettled([
      rtdbRemove(rtdbRef(rtdb, `${RTDB_MATERIALS_PATH}/${key}`)),
      rtdbRemove(rtdbRef(rtdb, `materials/${key}`)),
    ]);
  } catch {
    // ignore cleanup errors
  }
}

export async function purgeAllRtdbMaterials(): Promise<void> {
  if (!rtdb) return;
  try {
    await Promise.allSettled([
      rtdbRemove(rtdbRef(rtdb, RTDB_MATERIALS_PATH)),
      rtdbRemove(rtdbRef(rtdb, 'materials')),
    ]);
  } catch {
    // ignore cleanup errors
  }
}

export function subscribeRtdbMaterials(
  onData: (materials: StudyMaterialRecord[]) => void
): () => void {
  if (!rtdb) {
    return () => {};
  }
  const materialsNode = rtdbRef(rtdb, RTDB_MATERIALS_PATH);
  return onValue(
    materialsNode,
    (snapshot) => {
      const val = snapshot.val() as Record<string, StudyMaterialRecord> | null;
      if (!val || typeof val !== 'object') {
        onData([]);
        return;
      }
      const list = Object.values(val)
        .filter((item) => item && typeof item.id === 'string' && typeof item.fileUrl === 'string')
        .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
      onData(list);
    },
    (err) => {
      console.warn('[Prepskm] RTDB materials subscription skipped:', err.message);
    }
  );
}

export async function saveMockTestMetadataToRtdb(test: Record<string, unknown> & { id: string }): Promise<boolean> {
  if (!rtdb || !test.id) return false;
  try {
    const clean = JSON.parse(
      JSON.stringify({
        ...test,
        createdAtIso: (test.createdAtIso as string | undefined) || new Date().toISOString(),
        updatedAtIso: new Date().toISOString(),
      })
    );
    await rtdbSet(rtdbRef(rtdb, `mockTests/${sanitizeRtdbKey(test.id)}`), clean);
    return true;
  } catch (err) {
    console.warn('[Prepskm] RTDB mockTest sync skipped:', err);
    return false;
  }
}

export async function saveQuestionToRtdb(question: Record<string, unknown> & { id: string }): Promise<boolean> {
  if (!rtdb || !question.id) return false;
  try {
    const clean = JSON.parse(
      JSON.stringify({
        ...question,
        updatedAtIso: new Date().toISOString(),
      })
    );
    await rtdbSet(rtdbRef(rtdb, `questions/${sanitizeRtdbKey(question.id)}`), clean);
    return true;
  } catch (err) {
    console.warn('[Prepskm] RTDB question sync skipped:', err);
    return false;
  }
}

export async function deleteMockTestFromRtdb(testId: string, questionIds: string[] = []): Promise<void> {
  if (!rtdb) return;
  try {
    await rtdbRemove(rtdbRef(rtdb, `mockTests/${sanitizeRtdbKey(testId)}`));
    for (const qId of questionIds) {
      await rtdbRemove(rtdbRef(rtdb, `questions/${sanitizeRtdbKey(qId)}`));
    }
  } catch {
    // ignore cleanup errors
  }
}

export function subscribeRtdbMockTests(onData: (tests: MockTestRecord[]) => void): () => void {
  if (!rtdb) return () => {};
  const node = rtdbRef(rtdb, 'mockTests');
  return onValue(
    node,
    (snap) => {
      const val = snap.val() as Record<string, MockTestRecord> | null;
      if (!val || typeof val !== 'object') {
        onData([]);
        return;
      }
      const list = Object.values(val).filter((t) => t && typeof t.id === 'string' && typeof t.title === 'string');
      onData(list);
    },
    (err) => {
      console.warn('[Prepskm] RTDB mockTests subscription skipped:', err.message);
    }
  );
}

export function subscribeRtdbQuestions(onData: (questions: TestQuestionRecord[]) => void): () => void {
  if (!rtdb) return () => {};
  const node = rtdbRef(rtdb, 'questions');
  return onValue(
    node,
    (snap) => {
      const val = snap.val() as Record<string, TestQuestionRecord> | null;
      if (!val || typeof val !== 'object') {
        onData([]);
        return;
      }
      const list = Object.values(val)
        .filter((q) => q && typeof q.id === 'string' && typeof q.testId === 'string')
        .sort((a, b) => (a.questionNumber ?? 0) - (b.questionNumber ?? 0));
      onData(list);
    },
    (err) => {
      console.warn('[Prepskm] RTDB questions subscription skipped:', err.message);
    }
  );
}

/**
 * Production PDF Upload Pipeline (100% Direct Firebase Cloud Storage + Metadata-Only Firestore & RTDB):
 * 1) Uploads the PDF file directly from the browser to Firebase Cloud Storage (`gs://gen-lang-client-0125433687.firebasestorage.app`).
 *    Works on Netlify, Vercel, Firebase Hosting, AI Studio Preview, and localhost with ZERO custom upload server dependency.
 * 2) Validates that the database document contains ONLY the permanent download URL + compact metadata (< 64 KB << 1 MB).
 * 3) Saves the metadata document to Firebase Realtime Database & Firestore `materials/{id}` so every student sees the PDF immediately.
 */
export async function uploadPdfMaterialReliably(params: {
  material: Omit<StudyMaterialRecord, 'createdAt' | 'updatedAt' | 'createdAtIso' | 'fileUrl'>;
  file: File;
  isEdit?: boolean;
  onProgress?: (percent: number) => void;
}): Promise<ServerPdfUploadResult> {
  const { material, file, isEdit = false, onProgress } = params;

  if (file.size === 0) {
    throw new Error('Selected PDF file is empty (0 bytes).');
  }
  if (file.size > MAX_SERVER_PDF_BYTES) {
    throw new Error(
      `PDF is ${(file.size / (1024 * 1024)).toFixed(1)} MB (maximum supported size is 50 MB).`
    );
  }

  onProgress?.(4);
  const idToken = await getAdminBearerToken();

  // Step 1: Upload raw PDF directly to Firebase Cloud Storage (zero server/Netlify 404 dependency)
  const { downloadUrl: fileUrl, storagePath } = await uploadPdfToFirebaseStorage({
    file,
    subjectId: material.subjectId,
    chapterId: material.chapterId,
    materialId: material.id,
    title: material.title,
    onProgress,
  });

  onProgress?.(90);

  const nowIso = new Date().toISOString();
  const metadataRecord: Omit<StudyMaterialRecord, 'createdAt' | 'updatedAt' | 'createdAtIso'> = {
    ...material,
    fileUrl,
    storagePath,
    fileName: material.fileName || file.name,
    fileSizeBytes: file.size,
    mimeType: 'application/pdf',
  };

  // Hard guard: verify ONLY download URL + compact metadata (< 64 KB << 1 MB) enters Firestore / RTDB
  assertFirestoreMetadataOnlyPdfPayload(metadataRecord);

  const fullMaterial: StudyMaterialRecord = {
    ...metadataRecord,
    createdAtIso: nowIso,
  };

  // Step 2: Save ONLY the download URL + compact metadata (< 1 KB) to Firebase RTDB & Firestore
  const savedToRtdb = await saveMaterialMetadataToRtdb(fullMaterial);

  let syncedToFirestore = false;
  let firebaseQuotaWarning = false;
  try {
    await saveMaterial(metadataRecord, isEdit);
    syncedToFirestore = true;
  } catch (err) {
    if (isQuotaError(err)) {
      firebaseQuotaWarning = !savedToRtdb;
    } else if (!savedToRtdb) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(
        `PDF uploaded to Firebase Cloud Storage, but saving metadata to Firebase failed: ${msg}`
      );
    }
  }

  onProgress?.(95);

  // Step 3: Optionally mirror tiny URL metadata to local Express catalog if running on dev server
  const mirrored = await mirrorCatalogMetadataIfAvailable(metadataRecord, idToken);
  dispatchMaterialUpdated(mirrored ?? fullMaterial);

  onProgress?.(100);
  return {
    material: mirrored ?? fullMaterial,
    fileUrl,
    storagePath,
    fileSizeBytes: file.size,
    storageBackend: 'firebase-storage',
    syncedToFirebase: syncedToFirestore || savedToRtdb,
    firebaseQuotaWarning,
  };
}

/**
 * Persists a URL-based or edited material metadata record to Firebase RTDB & Firestore.
 */
export async function saveUrlMaterialReliably(params: {
  material: Omit<StudyMaterialRecord, 'createdAt' | 'updatedAt' | 'createdAtIso'>;
  isEdit?: boolean;
}): Promise<{ syncedToFirebase: boolean; firebaseQuotaWarning: boolean }> {
  const { material, isEdit = false } = params;
  assertFirestoreMetadataOnlyPdfPayload(material);
  const idToken = await getAdminBearerToken();

  const fullMaterial: StudyMaterialRecord = {
    ...material,
    createdAtIso: new Date().toISOString(),
  };

  const savedToRtdb = await saveMaterialMetadataToRtdb(fullMaterial);

  let syncedToFirestore = false;
  let firebaseQuotaWarning = false;
  try {
    await saveMaterial(material, isEdit);
    syncedToFirestore = true;
  } catch (err) {
    if (isQuotaError(err)) {
      firebaseQuotaWarning = !savedToRtdb;
    } else if (!savedToRtdb) {
      throw err;
    }
  }

  const mirrored = await mirrorCatalogMetadataIfAvailable(material, idToken);
  dispatchMaterialUpdated(mirrored ?? fullMaterial);

  return {
    syncedToFirebase: syncedToFirestore || savedToRtdb,
    firebaseQuotaWarning,
  };
}

export async function fetchServerMaterialsCatalog(): Promise<StudyMaterialRecord[]> {
  if (serverCatalogAvailable === false) return [];

  try {
    const res = await fetch('/api/materials/catalog', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (res.status === 404 || res.status === 405) {
      serverCatalogAvailable = false;
      return [];
    }
    const contentType = res.headers.get('content-type') || '';
    if (!res.ok || !contentType.includes('application/json')) {
      serverCatalogAvailable = false;
      return [];
    }
    const data = (await res.json()) as { ok?: boolean; materials?: StudyMaterialRecord[] };
    serverCatalogAvailable = true;
    return Array.isArray(data.materials) ? data.materials : [];
  } catch {
    serverCatalogAvailable = false;
    return [];
  }
}

export async function deleteServerMaterialIfPresent(materialId: string): Promise<void> {
  dispatchMaterialDeleted(materialId);
  await deleteMaterialMetadataFromRtdb(materialId);
  if (serverCatalogAvailable === false) return;

  try {
    const user = auth.currentUser;
    if (!user) return;
    const idToken = await user.getIdToken();
    const res = await fetch(`/api/materials/${encodeURIComponent(materialId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (res.status === 404 || res.status === 405) {
      serverCatalogAvailable = false;
    }
  } catch {
    serverCatalogAvailable = false;
  }
}
