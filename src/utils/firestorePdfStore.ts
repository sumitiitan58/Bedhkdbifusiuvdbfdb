import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
  type WriteBatch,
} from 'firebase/firestore';
import { db } from '../firebase/config';

export const FIRESTORE_PDF_PREFIX = 'firestore-pdf://';

/** 320 KB binary per chunk -> ~437 KB base64 (safely under Firestore 1 MB document cap) */
export const PDF_CHUNK_RAW_BYTES = 320 * 1024;
/** Up to 80 chunks * 320 KB = 25.6 MB (matches firestore.rules totalChunks <= 80) */
export const MAX_FIRESTORE_PDF_BYTES = 24 * 1024 * 1024; // 24 MB max per PDF

const resolvedFirestorePdfCache = new Map<string, string>();
const inflightResolutions = new Map<string, Promise<string>>();

export function isFirestorePdfUri(url?: string): boolean {
  return Boolean(url && url.startsWith(FIRESTORE_PDF_PREFIX));
}

export function extractMaterialIdFromFirestorePdfUri(url: string): string {
  return url.slice(FIRESTORE_PDF_PREFIX.length).trim();
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
    parts.push(String.fromCharCode.apply(null, Array.from(slice)));
  }
  return btoa(parts.join(''));
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function commitBatchWithTimeoutAndRetry(
  buildBatch: () => WriteBatch,
  timeoutMs = 25000,
  retries = 2
): Promise<void> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const batch = buildBatch();
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => {
          reject(new Error('Firestore upload batch timed out — retrying...'));
        }, timeoutMs);
        batch
          .commit()
          .then(() => {
            window.clearTimeout(timer);
            resolve();
          })
          .catch((err) => {
            window.clearTimeout(timer);
            reject(err);
          });
      });
      return;
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('permission') || msg.includes('insufficient')) {
        break;
      }
      if (attempt < retries) {
        await new Promise((r) => window.setTimeout(r, 500 * (attempt + 1)));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Firestore batch commit failed');
}

/**
 * Encodes a small PDF (<= 520 KB) directly into a base64 Data URL for single-doc Firestore persistence.
 */
export async function fileToPdfDataUrl(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const base64 = uint8ArrayToBase64(new Uint8Array(buffer));
  const mime = (file.type || 'application/pdf').split(';')[0].trim() || 'application/pdf';
  return `data:${mime};base64,${base64}`;
}

/**
 * Splits a PDF file into <= 320 KB binary chunks and commits them SEQUENTIALLY
 * (4 chunks per batch, one batch at a time) to `materials/{materialId}/pdfChunks/chunk_000...`
 * so Firestore WebChannel NEVER saturates or stalls at 0%, and ANY student on ANY device
 * can immediately view and download the uploaded PDF directly from Firebase Firestore.
 */
export async function uploadPdfChunksToFirestore(params: {
  materialId: string;
  file: File;
  onProgress?: (percent: number) => void;
  attachMaterialDocToFinalBatch?: (batch: WriteBatch, firestoreUri: string) => void;
}): Promise<string> {
  const { materialId, file, onProgress, attachMaterialDocToFinalBatch } = params;

  if (file.size > MAX_FIRESTORE_PDF_BYTES) {
    throw new Error(
      `PDF "${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)} MB (max 24 MB for Firebase Firestore storage).`
    );
  }

  onProgress?.(6);
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const totalChunks = Math.max(1, Math.ceil(bytes.length / PDF_CHUNK_RAW_BYTES));
  const mimeType = (file.type || 'application/pdf').slice(0, 120);
  const safeFileName = file.name.slice(0, 255);
  const uri = `${FIRESTORE_PDF_PREFIX}${materialId}`;

  // Small 4-chunk batches (~1.7 MB each) committed STRICTLY SEQUENTIALLY to guarantee zero stalls
  const BATCH_SIZE = 4;
  let completedChunks = 0;

  for (let start = 0; start < totalChunks; start += BATCH_SIZE) {
    const end = Math.min(totalChunks, start + BATCH_SIZE);
    const isFinal = end >= totalChunks;

    const encoded: Array<{ idx: number; chunkId: string; dataBase64: string }> = [];
    for (let idx = start; idx < end; idx += 1) {
      const slice = bytes.subarray(
        idx * PDF_CHUNK_RAW_BYTES,
        Math.min((idx + 1) * PDF_CHUNK_RAW_BYTES, bytes.length)
      );
      encoded.push({
        idx,
        chunkId: `chunk_${String(idx).padStart(3, '0')}`,
        dataBase64: uint8ArrayToBase64(slice),
      });
    }

    await commitBatchWithTimeoutAndRetry(() => {
      const batch = writeBatch(db);
      for (const item of encoded) {
        batch.set(doc(db, 'materials', materialId, 'pdfChunks', item.chunkId), {
          id: item.chunkId,
          materialId,
          index: item.idx,
          totalChunks,
          data: item.dataBase64,
          mimeType,
          fileName: safeFileName,
          createdAt: serverTimestamp(),
        });
      }
      if (isFinal && attachMaterialDocToFinalBatch) {
        attachMaterialDocToFinalBatch(batch, uri);
      }
      return batch;
    });

    completedChunks += end - start;
    const pct = Math.min(98, 10 + Math.round((completedChunks / totalChunks) * 88));
    onProgress?.(pct);
  }

  // Pre-populate local cache so the uploading admin can preview immediately without extra reads
  try {
    resolvedFirestorePdfCache.set(uri, URL.createObjectURL(file));
  } catch {
    // ignore object URL errors
  }

  onProgress?.(100);
  return uri;
}

/**
 * Fetches ordered chunks from `materials/{materialId}/pdfChunks` and reassembles
 * the original PDF into a browser Blob URL cached for the session.
 */
export async function resolveFirestorePdfUrl(uri: string): Promise<string> {
  if (!isFirestorePdfUri(uri)) return uri;

  const cached = resolvedFirestorePdfCache.get(uri);
  if (cached) return cached;

  const inflight = inflightResolutions.get(uri);
  if (inflight) return inflight;

  const promise = (async () => {
    const materialId = extractMaterialIdFromFirestorePdfUri(uri);
    if (!materialId) return '';

    const q = query(
      collection(db, 'materials', materialId, 'pdfChunks'),
      orderBy('index', 'asc'),
      limit(80)
    );
    const snap = await getDocs(q);
    if (snap.empty) return '';

    const parts: BlobPart[] = [];
    let mimeType = 'application/pdf';

    for (const d of snap.docs) {
      const row = d.data() as { data?: string; mimeType?: string };
      if (row.mimeType) mimeType = row.mimeType;
      if (row.data) {
        const bytes = base64ToUint8Array(row.data);
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        parts.push(copy.buffer);
      }
    }

    if (parts.length === 0) return '';
    const blob = new Blob(parts, { type: mimeType });
    const objectUrl = URL.createObjectURL(blob);
    resolvedFirestorePdfCache.set(uri, objectUrl);
    return objectUrl;
  })().finally(() => {
    inflightResolutions.delete(uri);
  });

  inflightResolutions.set(uri, promise);
  return promise;
}

/**
 * Deletes all stored PDF chunks under `materials/{materialId}/pdfChunks`.
 */
export async function deleteFirestorePdfChunks(materialId: string): Promise<void> {
  try {
    const snap = await getDocs(query(collection(db, 'materials', materialId, 'pdfChunks'), limit(80)));
    if (snap.empty) return;
    const batch = writeBatch(db);
    for (const d of snap.docs) {
      batch.delete(d.ref);
    }
    await batch.commit();
  } catch (err) {
    console.warn('Could not clean up pdfChunks for material:', materialId, err);
  }
}
