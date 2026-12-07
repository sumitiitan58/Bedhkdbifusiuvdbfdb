import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { auth, storage } from '../firebase/config';
import { saveMaterial } from '../services/firestoreService';
import type { StudyMaterialRecord } from '../types';
import {
  assertFirestoreMetadataOnlyPdfPayload,
  buildFirebasePdfStoragePath,
} from './pdfStorageHelpers';

export const MATERIALS_UPDATED_EVENT = 'prepskm:materials-updated';
export const MATERIALS_DELETED_EVENT = 'prepskm:materials-deleted';

export const MAX_SERVER_PDF_BYTES = 50 * 1024 * 1024; // 50 MB

export interface ServerPdfUploadResult {
  material: StudyMaterialRecord;
  fileUrl: string;
  storagePath: string;
  fileSizeBytes: number;
  storageBackend: 'firebase-storage' | 'server-fallback';
  syncedToFirebase: boolean;
  firebaseQuotaWarning: boolean;
}

function encodeUtf8Base64(jsonObj: Record<string, unknown>): string {
  const json = JSON.stringify(jsonObj);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /quota\s+limit\s+exceeded|quota\s+exceeded|resource[-_ ]exhausted/i.test(msg);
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

/**
 * Uploads a PDF binary directly to Firebase Cloud Storage (`materials/<subject>/<chapter>/<id>_<name>.pdf`)
 * and returns its permanent public HTTPS download URL + Storage path.
 * Never embeds PDF bytes into Firestore.
 */
export function uploadPdfToFirebaseStorage(params: {
  file: File;
  subjectId: string;
  chapterId: string;
  materialId: string;
  title?: string;
  onProgress?: (percent: number) => void;
  stallTimeoutMs?: number;
}): Promise<{ downloadUrl: string; storagePath: string }> {
  const { file, subjectId, chapterId, materialId, title, onProgress, stallTimeoutMs = 12_000 } = params;
  const storagePath = buildFirebasePdfStoragePath({
    subjectId,
    chapterId,
    materialId,
    fileName: file.name,
  });

  const fileRef = ref(storage, storagePath);

  return new Promise((resolve, reject) => {
    let settled = false;
    let lastBytes = 0;

    const task = uploadBytesResumable(fileRef, file, {
      contentType: 'application/pdf',
      cacheControl: 'public, max-age=31536000',
      customMetadata: {
        materialId: materialId.slice(0, 128),
        subjectId: subjectId.slice(0, 128),
        chapterId: chapterId.slice(0, 128),
        ...(title ? { title: title.slice(0, 180) } : {}),
      },
    });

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
              'Firebase Cloud Storage upload stalled (check Storage bucket & storage.rules deployment).'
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
            'Firebase Cloud Storage did not respond in time (verify Storage bucket & storage.rules).'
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
          const pct = Math.max(5, Math.min(85, Math.round((snap.bytesTransferred / snap.totalBytes) * 85)));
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

function postRawPdfToServerFallback(params: {
  file: File;
  metaHeader: string;
  idToken: string;
  onProgress?: (percent: number) => void;
}): Promise<{ material: StudyMaterialRecord; fileUrl: string; fileSizeBytes: number }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/materials/upload-pdf', true);
    xhr.timeout = 90_000;
    xhr.setRequestHeader('Content-Type', 'application/pdf');
    xhr.setRequestHeader('Authorization', `Bearer ${params.idToken}`);
    xhr.setRequestHeader('X-Prepskm-Material-Meta', params.metaHeader);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        const pct = Math.max(10, Math.min(88, Math.round((ev.loaded / ev.total) * 88)));
        params.onProgress?.(pct);
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading PDF to server fallback. Please retry.'));
    };
    xhr.ontimeout = () => {
      reject(new Error('PDF upload timed out. Please check your connection and retry.'));
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}') as {
          ok?: boolean;
          error?: string;
          material?: StudyMaterialRecord;
          fileUrl?: string;
          fileSizeBytes?: number;
        };
        if (xhr.status >= 200 && xhr.status < 300 && parsed.ok && parsed.material && parsed.fileUrl) {
          resolve({
            material: parsed.material,
            fileUrl: parsed.fileUrl,
            fileSizeBytes: parsed.fileSizeBytes ?? params.file.size,
          });
          return;
        }
        reject(new Error(parsed.error || `PDF upload failed (HTTP ${xhr.status}).`));
      } catch {
        reject(new Error(`Unexpected server response (HTTP ${xhr.status}) while uploading PDF.`));
      }
    };

    xhr.send(params.file);
  });
}

/**
 * Production PDF Upload Pipeline (Firebase Cloud Storage + Metadata-Only Firestore):
 * 1) Uploads the PDF file directly to Firebase Cloud Storage (`uploadBytesResumable` -> `getDownloadURL`),
 *    keeping raw binary completely outside Firestore.
 *    (Falls back cleanly to server binary storage `/api/materials/upload-pdf` ONLY if the Firebase Storage
 *    bucket/rules are not yet enabled — NEVER embeds PDF bytes or base64 chunks into Firestore.)
 * 2) Validates that the Firestore document contains ONLY the download URL + compact metadata (< 64 KB << 1 MB).
 * 3) Saves the metadata document to Firestore `materials/{id}` and mirrors the tiny metadata entry to
 *    `/api/materials/catalog` so every student can open the PDF immediately.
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

  let fileUrl = '';
  let storagePath = '';
  let storageBackend: 'firebase-storage' | 'server-fallback' = 'firebase-storage';
  let serverMaterial: StudyMaterialRecord | null = null;

  // Step 1: Upload raw PDF directly to Firebase Cloud Storage (primary path)
  try {
    const cloudUpload = await uploadPdfToFirebaseStorage({
      file,
      subjectId: material.subjectId,
      chapterId: material.chapterId,
      materialId: material.id,
      title: material.title,
      onProgress,
    });
    fileUrl = cloudUpload.downloadUrl;
    storagePath = cloudUpload.storagePath;
    storageBackend = 'firebase-storage';
  } catch (storageErr) {
    console.warn(
      '[Prepskm] Firebase Cloud Storage upload unavailable, falling back to server binary store (never Firestore bytes):',
      storageErr
    );
    const metaHeader = encodeUtf8Base64({
      ...material,
      fileName: material.fileName || file.name,
      fileSizeBytes: file.size,
      mimeType: 'application/pdf',
    });
    const fallbackRes = await postRawPdfToServerFallback({
      file,
      metaHeader,
      idToken,
      onProgress,
    });
    fileUrl = fallbackRes.fileUrl;
    storagePath = '';
    storageBackend = 'server-fallback';
    serverMaterial = fallbackRes.material;
  }

  onProgress?.(90);

  const nowIso = new Date().toISOString();
  const metadataRecord: Omit<StudyMaterialRecord, 'createdAt' | 'updatedAt' | 'createdAtIso'> = {
    ...material,
    fileUrl,
    ...(storagePath ? { storagePath } : {}),
    fileName: material.fileName || file.name,
    fileSizeBytes: file.size,
    mimeType: 'application/pdf',
  };

  // Hard guard: verify ONLY download URL + compact metadata (< 64 KB << 1 MB) enters Firestore
  assertFirestoreMetadataOnlyPdfPayload(metadataRecord);

  const fullMaterial: StudyMaterialRecord = serverMaterial ?? {
    ...metadataRecord,
    createdAtIso: nowIso,
  };

  // Step 2: Mirror tiny metadata record (URL only, zero PDF binary) to shared catalog for instant availability
  if (storageBackend === 'firebase-storage') {
    try {
      const catalogRes = await fetch('/api/materials/catalog', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify(metadataRecord),
      });
      if (catalogRes.ok) {
        const json = (await catalogRes.json()) as { ok?: boolean; material?: StudyMaterialRecord };
        if (json.ok && json.material) {
          dispatchMaterialUpdated(json.material);
        } else {
          dispatchMaterialUpdated(fullMaterial);
        }
      } else {
        dispatchMaterialUpdated(fullMaterial);
      }
    } catch {
      dispatchMaterialUpdated(fullMaterial);
    }
  } else {
    dispatchMaterialUpdated(fullMaterial);
  }

  onProgress?.(94);

  // Step 3: Save ONLY the download URL + compact metadata (< 1 KB) to Firestore `materials/{id}`
  let syncedToFirebase = false;
  let firebaseQuotaWarning = false;
  try {
    await saveMaterial(metadataRecord, isEdit);
    syncedToFirebase = true;
  } catch (err) {
    if (isQuotaError(err)) {
      firebaseQuotaWarning = true;
    } else {
      console.warn('[Prepskm] Lightweight Firestore metadata sync skipped:', err);
    }
  }

  onProgress?.(100);
  return {
    material: fullMaterial,
    fileUrl,
    storagePath,
    fileSizeBytes: file.size,
    storageBackend,
    syncedToFirebase,
    firebaseQuotaWarning,
  };
}

/**
 * Persists a URL-based or edited material metadata record to the server catalog AND Firebase Firestore.
 */
export async function saveUrlMaterialReliably(params: {
  material: Omit<StudyMaterialRecord, 'createdAt' | 'updatedAt' | 'createdAtIso'>;
  isEdit?: boolean;
}): Promise<{ syncedToFirebase: boolean; firebaseQuotaWarning: boolean }> {
  const { material, isEdit = false } = params;
  assertFirestoreMetadataOnlyPdfPayload(material);
  const idToken = await getAdminBearerToken();

  let serverMaterial: StudyMaterialRecord | null = null;
  try {
    const res = await fetch('/api/materials/catalog', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(material),
    });
    if (res.ok) {
      const json = (await res.json()) as { ok?: boolean; material?: StudyMaterialRecord };
      if (json.ok && json.material) {
        serverMaterial = json.material;
        dispatchMaterialUpdated(json.material);
      }
    }
  } catch {
    // non-fatal if server catalog unreachable
  }

  let syncedToFirebase = false;
  let firebaseQuotaWarning = false;
  try {
    await saveMaterial(material, isEdit);
    syncedToFirebase = true;
  } catch (err) {
    if (isQuotaError(err) && serverMaterial) {
      firebaseQuotaWarning = true;
    } else if (!serverMaterial) {
      throw err;
    }
  }

  return { syncedToFirebase, firebaseQuotaWarning };
}

export async function fetchServerMaterialsCatalog(): Promise<StudyMaterialRecord[]> {
  try {
    const res = await fetch('/api/materials/catalog', {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { ok?: boolean; materials?: StudyMaterialRecord[] };
    return Array.isArray(data.materials) ? data.materials : [];
  } catch {
    return [];
  }
}

export async function deleteServerMaterialIfPresent(materialId: string): Promise<void> {
  try {
    const user = auth.currentUser;
    if (!user) return;
    const idToken = await user.getIdToken();
    await fetch(`/api/materials/${encodeURIComponent(materialId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${idToken}` },
    });
    dispatchMaterialDeleted(materialId);
  } catch {
    // ignore cleanup errors
  }
}
