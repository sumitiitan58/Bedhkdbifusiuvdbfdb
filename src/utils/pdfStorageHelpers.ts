export const MAX_FIRESTORE_METADATA_DOC_BYTES = 64 * 1024; // 64 KB cap (well under Firestore's 1 MB hard limit)
export const MAX_MATERIAL_FILE_URL_LENGTH = 4096;

/**
 * Builds a clean, path-traversal-free Firebase Cloud Storage object path for PDF materials.
 * Format: materials/<subjectId>/<chapterId>/<materialId>_<safeFileName>.pdf
 */
export function buildFirebasePdfStoragePath(params: {
  subjectId: string;
  chapterId: string;
  materialId: string;
  fileName: string;
}): string {
  const safeSubject =
    params.subjectId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'general';
  const safeChapter =
    params.chapterId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'chapter';
  const safeMaterialId =
    params.materialId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || `mat-${Date.now()}`;

  const rawBase = (params.fileName || 'material.pdf')
    .replace(/^.*[\\/]/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_{2,}/g, '_')
    .slice(0, 100);
  const ensuredPdf = /\.pdf$/i.test(rawBase) ? rawBase : `${rawBase || 'document'}.pdf`;

  return `materials/${safeSubject}/${safeChapter}/${safeMaterialId}_${ensuredPdf}`.slice(0, 480);
}

/**
 * Guarantees that PDF files are NEVER embedded as raw/base64 payloads inside Firestore documents.
 * Only Firebase Cloud Storage download URLs (or short HTTP/relative URLs) and compact metadata
 * are allowed in Firestore so every document stays safely below the 1 MB Firestore limit.
 */
export function assertFirestoreMetadataOnlyPdfPayload(payload: {
  fileUrl: string;
  mediaType?: string;
  mimeType?: string;
  [key: string]: unknown;
}): { estimatedBytes: number } {
  const url = String(payload.fileUrl ?? '').trim();
  if (!url) {
    throw new Error('Missing PDF download URL. Upload the PDF to Firebase Cloud Storage first.');
  }

  const lowerUrl = url.toLowerCase();
  if (
    lowerUrl.startsWith('data:application/pdf') ||
    lowerUrl.startsWith('data:application/octet-stream') ||
    lowerUrl.startsWith('firestore-pdf://')
  ) {
    throw new Error(
      'Direct PDF binary or base64 data cannot be saved inside a Firestore document. Upload the PDF to Firebase Cloud Storage and store only its download URL.'
    );
  }

  const isPdfRecord =
    payload.mediaType === 'pdf' ||
    (typeof payload.mimeType === 'string' && payload.mimeType.toLowerCase().includes('pdf'));

  if (isPdfRecord && url.length > MAX_MATERIAL_FILE_URL_LENGTH) {
    throw new Error(
      `PDF fileUrl length (${url.length} chars) exceeds the metadata URL limit (${MAX_MATERIAL_FILE_URL_LENGTH} chars). Store the PDF in Firebase Cloud Storage and save only the download URL.`
    );
  }

  const serialized = JSON.stringify(payload);
  const estimatedBytes = new TextEncoder().encode(serialized).length;
  if (estimatedBytes > MAX_FIRESTORE_METADATA_DOC_BYTES) {
    throw new Error(
      `Firestore metadata payload (${Math.round(estimatedBytes / 1024)} KB) exceeds the safe metadata cap (${Math.round(MAX_FIRESTORE_METADATA_DOC_BYTES / 1024)} KB). Keep binary files in Firebase Cloud Storage.`
    );
  }

  return { estimatedBytes };
}
