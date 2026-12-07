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

/**
 * Converts Firebase Cloud Storage SDK errors into clear, actionable admin messages
 * (never masking them behind unrelated HTTP 404 fallback errors).
 */
export function formatFirebaseStorageUploadError(
  err: unknown,
  bucketName = 'gen-lang-client-0125433687.firebasestorage.app'
): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '')
      : '';
  const rawMessage = err instanceof Error ? err.message : String(err ?? 'Unknown error');

  switch (code) {
    case 'storage/unauthorized':
      return `Firebase Cloud Storage permission denied on bucket "${bucketName}". Publish storage.rules with your admin Gmail allowed and sign in again.`;
    case 'storage/unauthenticated':
      return 'Firebase authentication expired. Please sign in again with your Admin Gmail before uploading PDFs.';
    case 'storage/bucket-not-found':
      return `Firebase Cloud Storage bucket "${bucketName}" was not found. Verify storageBucket in Firebase Console -> Build -> Storage.`;
    case 'storage/project-not-found':
      return `Firebase project for bucket "${bucketName}" was not found. Check firebaseConfig.`;
    case 'storage/quota-exceeded':
      return `Firebase Cloud Storage quota exceeded on bucket "${bucketName}". Check usage in Firebase Console -> Storage.`;
    case 'storage/retry-limit-exceeded':
      return `Firebase Cloud Storage upload timed out on "${bucketName}". Check your internet connection or Storage CORS/rules and retry.`;
    case 'storage/canceled':
      return 'PDF upload was canceled.';
    default:
      if (/bucket|404|not found/i.test(rawMessage)) {
        return `Firebase Cloud Storage bucket "${bucketName}" returned Not Found: ${rawMessage}`;
      }
      return `Firebase Cloud Storage upload failed (${code || 'storage-error'}): ${rawMessage}`;
  }
}

