import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  assertFirestoreMetadataOnlyPdfPayload,
  buildFirebasePdfStoragePath,
  formatFirebaseStorageUploadError,
} from './pdfStorageHelpers.ts';

describe('Firebase Cloud Storage PDF path & Firestore metadata-only guards', () => {
  it('builds sanitized Firebase Cloud Storage paths free of traversal characters', () => {
    const path = buildFirebasePdfStoragePath({
      subjectId: 'subj-physics',
      chapterId: 'ch-phy-electrostatics',
      materialId: 'mat-12345',
      fileName: '../../Electrostatics Short Notes (2027).pdf',
    });

    assert.equal(
      path,
      'materials/subj-physics/ch-phy-electrostatics/mat-12345_Electrostatics_Short_Notes_2027_.pdf'
    );
    assert.ok(!path.includes('..'));
    assert.ok(path.startsWith('materials/'));
    assert.ok(path.endsWith('.pdf'));
  });

  it('allows compact Firebase Cloud Storage download URLs and metadata in Firestore (< 1 MB)', () => {
    const res = assertFirestoreMetadataOnlyPdfPayload({
      id: 'mat-101',
      title: 'Electrostatics Formula Sheet',
      subjectId: 'subj-physics',
      chapterId: 'ch-phy-electrostatics',
      mediaType: 'pdf',
      mimeType: 'application/pdf',
      fileUrl:
        'https://firebasestorage.googleapis.com/v0/b/gen-lang-client-0125433687.firebasestorage.app/o/materials%2Fsubj-physics%2Fch-phy-electrostatics%2Fmat-101.pdf?alt=media&token=abc-123',
      storagePath: 'materials/subj-physics/ch-phy-electrostatics/mat-101.pdf',
      fileName: 'electrostatics.pdf',
      fileSizeBytes: 8_400_000,
    });

    assert.ok(res.estimatedBytes > 100 && res.estimatedBytes < 2048);
  });

  it('blocks direct base64 PDFs and legacy firestore-pdf:// URIs from being saved in Firestore docs', () => {
    assert.throws(
      () =>
        assertFirestoreMetadataOnlyPdfPayload({
          id: 'mat-bad-1',
          mediaType: 'pdf',
          mimeType: 'application/pdf',
          fileUrl: 'data:application/pdf;base64,JVBERi0xLjQK...',
        }),
      /Firebase Cloud Storage/i
    );

    assert.throws(
      () =>
        assertFirestoreMetadataOnlyPdfPayload({
          id: 'mat-bad-2',
          mediaType: 'pdf',
          fileUrl: 'firestore-pdf://mat-bad-2',
        }),
      /Firebase Cloud Storage/i
    );
  });

  it('formats Firebase Cloud Storage errors clearly with bucket context instead of opaque 404s', () => {
    const bucket = 'gen-lang-client-0125433687.firebasestorage.app';

    const unauth = formatFirebaseStorageUploadError({ code: 'storage/unauthorized' }, bucket);
    assert.match(unauth, /permission denied/i);
    assert.match(unauth, /storage\.rules/i);

    const missingBucket = formatFirebaseStorageUploadError(
      { code: 'storage/bucket-not-found' },
      bucket
    );
    assert.match(missingBucket, /not found/i);
    assert.match(missingBucket, /gen-lang-client-0125433687\.firebasestorage\.app/);

    const quota = formatFirebaseStorageUploadError({ code: 'storage/quota-exceeded' }, bucket);
    assert.match(quota, /quota exceeded/i);
  });
});
