import { auth } from '../firebase/config';
import { saveMaterial } from '../services/firestoreService';
import type { StudyMaterialRecord } from '../types';

export const MATERIALS_UPDATED_EVENT = 'prepskm:materials-updated';
export const MATERIALS_DELETED_EVENT = 'prepskm:materials-deleted';

export const MAX_SERVER_PDF_BYTES = 50 * 1024 * 1024; // 50 MB

export interface ServerPdfUploadResult {
  material: StudyMaterialRecord;
  fileUrl: string;
  fileSizeBytes: number;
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

function postRawPdfWithProgress(params: {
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
        const pct = Math.max(5, Math.min(88, Math.round((ev.loaded / ev.total) * 88)));
        params.onProgress?.(pct);
      }
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading PDF to server. Please retry.'));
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
 * Reliable 1-by-1 PDF upload pipeline:
 * 1) Streams the raw PDF binary directly to `/api/materials/upload-pdf` (zero base64 bloat, up to 50 MB).
 * 2) Persists the PDF + catalog record on the server so ALL students can immediately view & download it.
 * 3) Syncs ONLY a tiny ~500-byte metadata doc (1 write unit) to Firebase Firestore (gracefully succeeds
 *    if Firebase daily free-tier quota is temporarily exhausted).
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

  const metaHeader = encodeUtf8Base64({
    ...material,
    fileName: material.fileName || file.name,
    fileSizeBytes: file.size,
    mimeType: file.type || 'application/pdf',
  });

  const serverRes = await postRawPdfWithProgress({
    file,
    metaHeader,
    idToken,
    onProgress,
  });

  onProgress?.(92);

  // Immediately broadcast so Study Materials updates in real time on this client
  dispatchMaterialUpdated(serverRes.material);

  // Best-effort lightweight (~500 bytes = 1 write unit) Firebase Firestore metadata sync
  let syncedToFirebase = false;
  let firebaseQuotaWarning = false;
  try {
    await saveMaterial(
      {
        ...material,
        fileUrl: serverRes.fileUrl,
        fileName: serverRes.material.fileName || file.name,
        fileSizeBytes: serverRes.fileSizeBytes,
        mimeType: 'application/pdf',
      },
      isEdit
    );
    syncedToFirebase = true;
  } catch (err) {
    if (isQuotaError(err)) {
      firebaseQuotaWarning = true;
    } else {
      // Server already durably saved the PDF & metadata for all users; log non-blocking sync warning
      console.warn('[Prepskm] Lightweight Firestore metadata sync skipped:', err);
    }
  }

  onProgress?.(100);
  return {
    material: serverRes.material,
    fileUrl: serverRes.fileUrl,
    fileSizeBytes: serverRes.fileSizeBytes,
    syncedToFirebase,
    firebaseQuotaWarning,
  };
}

/**
 * Persists a URL-based or edited material record to the server catalog AND Firebase Firestore.
 */
export async function saveUrlMaterialReliably(params: {
  material: Omit<StudyMaterialRecord, 'createdAt' | 'updatedAt' | 'createdAtIso'>;
  isEdit?: boolean;
}): Promise<{ syncedToFirebase: boolean; firebaseQuotaWarning: boolean }> {
  const { material, isEdit = false } = params;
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
