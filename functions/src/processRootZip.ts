/**
 * Firebase Cloud Function (2nd Gen) — Automated Root ZIP Processor for Prepskm
 *
 * Strictly enforces the 3 Prepskm Storage processing rules:
 * 1. Processes ONLY `.zip` files uploaded directly to the root directory of Firebase Storage.
 * 2. Completely IGNORES the `materials/` folder and every nested folder/sub-path.
 * 3. Unpacks PDFs from each root ZIP and maps them into `materials/<subjectId>/<chapterId>/...`
 *    according to the 2026–27 Prepskm Master Curriculum Blueprint, then writes ONLY the
 *    Cloud Storage download URL + metadata + unique Admin serialCode to RTDB (`materials_v2`)
 *    and Firestore (`materials`) so every Firestore document stays well under 1 MB.
 *
 * Deployment (Firebase Blaze Plan):
 *   firebase deploy --only functions:processPrepskmRootZip
 */

import { onObjectFinalized } from 'firebase-functions/v2/storage';
import * as logger from 'firebase-functions/logger';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getStorage } from 'firebase-admin/storage';
import { getDatabase } from 'firebase-admin/database';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import JSZip from 'jszip';
import crypto from 'node:crypto';

if (getApps().length === 0) {
  initializeApp();
}

const TARGET_BUCKET = 'gen-lang-client-0125433687.firebasestorage.app';
const RTDB_MATERIALS_PATH = 'materials_v2';

/**
 * Rule 1 & Rule 2 Guard:
 * Returns true ONLY for `.zip` files directly at the bucket root.
 * Immediately ignores `materials/` and any nested folder.
 */
function isRootZipOnly(objectPath: string): boolean {
  const clean = (objectPath || '').trim().replace(/^\/+/, '');
  if (!clean || clean.includes('/')) return false; // Ignores `materials/*` and all subfolders
  if (clean.toLowerCase() === 'materials') return false;
  if (clean.startsWith('.') || clean.startsWith('__MACOSX')) return false;
  return clean.toLowerCase().endsWith('.zip');
}

function sanitizeFileName(fileName: string): string {
  const cleaned = fileName
    .replace(/[^\w.\-() ]+/g, '_')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .slice(0, 120);
  return cleaned.toLowerCase().endsWith('.pdf') ? cleaned : `${cleaned}.pdf`;
}

function detectTrack(zipName: string, samplePaths: string[]): string {
  const lz = zipName.toLowerCase();
  if (/neet/i.test(lz)) return 'neet';
  if (/(^|[^a-z])jee([^a-z]|$)/i.test(lz)) return 'jee';
  if (/class[_\s-]*9(?![0-9])/i.test(lz)) return 'cbse-9';
  if (/class[_\s-]*10(?![0-9])/i.test(lz)) return 'cbse-10';
  if (/class[_\s-]*11[_\s-]*board|cbse[_\s-]*class[_\s-]*11(?![0-9])/i.test(lz)) return 'cbse-11';
  if (/class[_\s-]*12[_\s-]*board|cbse[_\s-]*class[_\s-]*12(?![0-9])/i.test(lz)) return 'cbse-12';
  const joined = samplePaths.slice(0, 40).join(' ').toLowerCase();
  if (/prepskm_jee_pcm_96|jee_physics|jee_notes/.test(joined)) return 'jee';
  if (/neet/.test(joined)) return 'neet';
  return 'jee';
}

function detectSubjectId(track: string, innerPath: string): string {
  const l = innerPath.toLowerCase();
  if (track === 'cbse-9' || track === 'cbse-10') {
    if (/(social|sst|history|geography|political|civics|economics)/.test(l)) return 'subj-sst';
    if (/(english|beehive|moments|kaveri|first_flight|footprints|code184)/.test(l)) return 'subj-english';
    if (/(hindi|kshitij|kritika|sparsh|sanchayan|ganga|code002|code085)/.test(l)) return 'subj-hindi';
    if (/(math|ganita|code041|code241)/.test(l)) return 'subj-mathematics';
    return 'subj-science';
  }
  if (/(english|hornbill|snapshots|flamingo|vistas|code301)/.test(l)) return 'subj-english';
  if (/(hindi|aaroh|vitan|antra|antral|abhivyakti|code302|code002)/.test(l)) return 'subj-hindi';
  if (/(biology|botany|zoology|code044)/.test(l)) return 'subj-biology';
  if (/(math|code041)/.test(l)) return 'subj-mathematics';
  if (/(chem|code043)/.test(l)) return 'subj-chemistry';
  return 'subj-physics';
}

function detectSection(innerPath: string): string {
  const l = innerPath.toLowerCase();
  if (/(mind[\s_-]?map|flowchart)/.test(l)) return 'Mindmaps';
  if (/(dpp|daily[\s_-]?practice|worksheet)/.test(l)) return 'DPPs';
  if (/(formula|cheat[\s_-]?sheet)/.test(l)) return 'Formula Sheets';
  if (/(pyq|previous[\s_-]?year)/.test(l)) return 'Chapter PYQs';
  return 'Notes';
}

function resolveCohorts(track: string, innerPath: string): string[] {
  const l = innerPath.toLowerCase();
  if (track === 'cbse-9') return ['class-9'];
  if (track === 'cbse-10') return ['class-10'];
  if (track === 'cbse-11') return ['class-11-board'];
  if (track === 'cbse-12') return ['class-12-board'];
  if (track === 'neet') {
    return /class[_\s-]*11/.test(l)
      ? ['class-11-neet', 'neet-dropper']
      : ['class-12-neet', 'neet-dropper'];
  }
  return /class[_\s-]*11/.test(l)
    ? ['class-11-jee', 'jee-dropper']
    : ['class-12-jee', 'jee-dropper'];
}

export const processPrepskmRootZip = onObjectFinalized(
  {
    bucket: TARGET_BUCKET,
    region: 'asia-south1',
    memory: '2GiB',
    timeoutSeconds: 540,
  },
  async (event) => {
    const filePath = event.data.name || '';

    // Enforce Rule 1 & Rule 2 immediately — zero work done on `materials/` or non-root files
    if (!isRootZipOnly(filePath)) {
      logger.info('Ignoring non-root or non-ZIP object', { filePath });
      return;
    }

    const bucket = getStorage().bucket(event.data.bucket);
    const rtdb = getDatabase();
    const firestore = getFirestore();

    logger.info('Unpacking root ZIP archive', { filePath });
    const [zipBytes] = await bucket.file(filePath).download();
    const archive = await JSZip.loadAsync(zipBytes);

    const allPaths = Object.keys(archive.files).filter((p) => {
      if (p.endsWith('/') || p.includes('__MACOSX/')) return false;
      const base = p.split('/').pop() || p;
      if (base.startsWith('._') || !base.toLowerCase().endsWith('.pdf')) return false;
      if (/master_curriculum_blueprint/i.test(p)) return false;
      return true;
    });

    const track = detectTrack(filePath, allPaths);
    let processedCount = 0;

    for (const innerPath of allPaths) {
      const entry = archive.file(innerPath);
      if (!entry) continue;

      const fileName = innerPath.split('/').pop() || innerPath;
      const subjectId = detectSubjectId(track, innerPath);
      const sectionName = detectSection(innerPath);
      const cohorts = resolveCohorts(track, innerPath);

      const parentFolder = innerPath.split('/').slice(-2, -1)[0] || 'general';
      const chapterSlug = parentFolder
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48);
      const chapterId = `chap-${track}-${chapterSlug || 'general'}`;

      const hash = crypto
        .createHash('sha1')
        .update(`${filePath}::${innerPath}`)
        .digest('hex')
        .slice(0, 10);
      const materialId = `mat-zip-${hash}`;
      const safePdfName = sanitizeFileName(fileName);
      const destinationPath = `materials/${subjectId}/${chapterId}/${materialId}_${safePdfName}`;
      const downloadToken = crypto.randomUUID();

      const pdfBuffer = await entry.async('nodebuffer');
      await bucket.file(destinationPath).save(pdfBuffer, {
        contentType: 'application/pdf',
        metadata: {
          cacheControl: 'public, max-age=31536000',
          metadata: {
            firebaseStorageDownloadTokens: downloadToken,
            materialId,
            subjectId,
            chapterId,
          },
        },
      });

      const downloadUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(
        destinationPath
      )}?alt=media&token=${downloadToken}`;

      const serialCode = `PSKM-${subjectId.replace('subj-', '').slice(0, 3).toUpperCase()}-${track
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')}-${String(processedCount + 1).padStart(4, '0')}`;

      const nowIso = new Date().toISOString();
      const metadataDoc = {
        id: materialId,
        serialCode,
        title: fileName.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim(),
        subjectId,
        chapterId,
        sectionName,
        resourceType: sectionName,
        mediaType: 'pdf',
        cohorts,
        fileUrl: downloadUrl,
        storagePath: destinationPath,
        fileName,
        fileSizeBytes: pdfBuffer.byteLength,
        mimeType: 'application/pdf',
        isPublished: true,
        description: `Auto-unpacked from root ZIP ${filePath}`,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };

      // Save ONLY download URL + metadata (always << 1 MB)
      await Promise.allSettled([
        rtdb.ref(`${RTDB_MATERIALS_PATH}/${materialId}`).set(metadataDoc),
        firestore
          .collection('materials')
          .doc(materialId)
          .set({ ...metadataDoc, createdAt: FieldValue.serverTimestamp() }, { merge: true }),
      ]);

      processedCount += 1;
    }

    logger.info('Completed root ZIP Blueprint processing', {
      filePath,
      track,
      processedCount,
    });
  }
);
