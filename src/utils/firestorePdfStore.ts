import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  writeBatch,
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
  let binary = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const slice = bytes.subarray(i, Math.min(i + CHUNK, bytes.length));
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Splits a PDF file into <= 320 KB binary chunks and stores them in Firestore at
 * `materials/{materialId}/pdfChunks/chunk_000`, `chunk_001`, ... so ANY student
 * on ANY device can view and download the uploaded PDF directly from the database.
 */
export async function uploadPdfChunksToFirestore(params: {
  materialId: string;
  file: File;
  onProgress?: (percent: number) => void;
}): Promise<string> {
  const { materialId, file, onProgress } = params;

  if (file.size > MAX_FIRESTORE_PDF_BYTES) {
    throw new Error(
      `PDF "${file.name}" is ${(file.size / (1024 * 1024)).toFixed(1)} MB (max 15 MB for instant database storage).`
    );
  }

  onProgress?.(15);
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const totalChunks = Math.max(1, Math.ceil(bytes.length / PDF_CHUNK_RAW_BYTES));
  const mimeType = (file.type || 'application/pdf').slice(0, 120);
  const safeFileName = file.name.slice(0, 255);

  // Commit in batches of up to 8 chunks (~3.5 MB/batch) so Firestore writes stay fast & reliable
  const BATCH_SIZE = 8;
  for (let start = 0; start < totalChunks; start += BATCH_SIZE) {
    const batch = writeBatch(db);
    const end = Math.min(totalChunks, start + BATCH_SIZE);

    for (let idx = start; idx < end; idx += 1) {
      const chunkId = `chunk_${String(idx).padStart(3, '0')}`;
      const slice = bytes.subarray(
        idx * PDF_CHUNK_RAW_BYTES,
        Math.min((idx + 1) * PDF_CHUNK_RAW_BYTES, bytes.length)
      );
      const dataBase64 = uint8ArrayToBase64(slice);

      batch.set(doc(db, 'materials', materialId, 'pdfChunks', chunkId), {
        id: chunkId,
        materialId,
        index: idx,
        totalChunks,
        data: dataBase64,
        mimeType,
        fileName: safeFileName,
        createdAt: serverTimestamp(),
      });
    }

    await batch.commit();
    const pct = Math.min(98, 15 + Math.round((end / totalChunks) * 83));
    onProgress?.(pct);
  }

  const uri = `${FIRESTORE_PDF_PREFIX}${materialId}`;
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
