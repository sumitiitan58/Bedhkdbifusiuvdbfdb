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
export const MAX_FIRESTORE_PDF_BYTES = 15 * 1024 * 1024; // 15 MB max per PDF

const resolvedFirestorePdfCache = new Map<string, string>();
const inflightResolutions = new Map<string, Promise<string>>();

export function isFirestorePdfUri(url?: string): boolean {
  return Boolean(url && url.startsWith(FIRESTORE_PDF_PREFIX));
}

export function extractMaterialIdFromFirestorePdfUri(url: string): string {
  return url.slice(FIRESTORE_PDF_PREFIX.length).trim();
}

function uint8ArrayToBase64(bytes: Uint8Array): string {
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
  retries = 1
): Promise<void> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const batch = buildBatch();
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => {
          reject(new Error('Firestore batch commit timed out — retrying...'));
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
      if (attempt < retries) {
        await new Promise((r) => window.setTimeout(r, 400 * (attempt + 1)));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Firestore batch commit failed');
}

/**
 * Splits a PDF file into <= 320 KB binary chunks and commits them in parallel batches to
 * `materials/{materialId}/pdfChunks/chunk_000`, `chunk_001`, ... so ANY student on ANY device
 * can view and download the uploaded PDF directly from Firestore.
 * Optionally commits the parent `materials/{materialId}` doc inside the final batch!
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
      `PDF "${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)} MB (max 15 MB for instant database storage).`
    );
  }

  onProgress?.(10);
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const totalChunks = Math.max(1, Math.ceil(bytes.length / PDF_CHUNK_RAW_BYTES));
  const mimeType = (file.type || 'application/pdf').slice(0, 120);
  const safeFileName = file.name.slice(0, 255);
  const uri = `${FIRESTORE_PDF_PREFIX}${materialId}`;

  // Pre-encode all chunk slices into batch groups (up to 8 chunks ~3.5 MB per batch)
  const BATCH_SIZE = 8;
  const batchRanges: Array<{ start: number; end: number; isFinal: boolean }> = [];
  for (let start = 0; start < totalChunks; start += BATCH_SIZE) {
    const end = Math.min(totalChunks, start + BATCH_SIZE);
    batchRanges.push({ start, end, isFinal: end >= totalChunks });
  }

  let completedChunks = 0;

  // Commit non-final batches in parallel (up to 3 concurrent batches)
  const nonFinal = batchRanges.filter((r) => !r.isFinal);
  const finalRange = batchRanges[batchRanges.length - 1];

  const commitRange = async (range: { start: number; end: number; isFinal: boolean }) => {
    const encoded: Array<{ idx: number; chunkId: string; dataBase64: string }> = [];
    for (let idx = range.start; idx < range.end; idx += 1) {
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
      if (range.isFinal && attachMaterialDocToFinalBatch) {
        attachMaterialDocToFinalBatch(batch, uri);
      }
      return batch;
    });

    completedChunks += range.end - range.start;
    const pct = Math.min(98, 12 + Math.round((completedChunks / totalChunks) * 86));
    onProgress?.(pct);
  };

  if (nonFinal.length > 0) {
    let cursor = 0;
    const parallelBatches = Math.min(3, nonFinal.length);
    await Promise.all(
      Array.from({ length: parallelBatches }, async () => {
        while (cursor < nonFinal.length) {
          const r = nonFinal[cursor];
          cursor += 1;
          if (r) await commitRange(r);
        }
      })
    );
  }

  if (finalRange) {
    await commitRange(finalRange);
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
      limit(60)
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
    const snap = await getDocs(query(collection(db, 'materials', materialId, 'pdfChunks'), limit(60)));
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
