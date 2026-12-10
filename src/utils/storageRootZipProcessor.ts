import JSZip from 'jszip';
import {
  deleteObject,
  getDownloadURL,
  getMetadata,
  listAll,
  ref,
} from 'firebase/storage';
import { storage, storageBucketName } from '../firebase/config';
import { uploadPdfMaterialReliably } from './serverPdfUpload';
import {
  filterRootZipObjects,
  isEligibleRootZipPath,
  parseZipCentralDirectoryEntries,
  type StorageRootZipObject,
  type ZipEntryPlan,
} from './storageRootZipMapper';

export interface RootZipScanResult {
  bucket: string;
  rootZips: StorageRootZipObject[];
  ignoredFolders: string[];
  ignoredRootNonZipCount: number;
}

/**
 * Rule 1 & Rule 2:
 * Scans ONLY the root directory of Firebase Storage (`ref(storage, '')`).
 * - Completely ignores `result.prefixes` (including `materials/` and any other folder).
 * - Filters `result.items` strictly to root `.zip` archives.
 */
export async function listFirebaseStorageRootZips(): Promise<RootZipScanResult> {
  const rootRef = ref(storage, '');
  const listRes = await listAll(rootRef);

  // Rule 2: Track ignored folders purely for admin visibility; NEVER recurse into them!
  const ignoredFolders = listRes.prefixes.map((p) => p.name);

  const eligibleRefs = filterRootZipObjects(
    listRes.items.map((itemRef) => ({
      name: itemRef.name,
      fullPath: itemRef.fullPath,
      itemRef,
    }))
  );

  const ignoredRootNonZipCount = Math.max(0, listRes.items.length - eligibleRefs.length);

  const rootZips: StorageRootZipObject[] = await Promise.all(
    eligibleRefs.map(async ({ itemRef }) => {
      try {
        const meta = await getMetadata(itemRef);
        return {
          name: itemRef.name,
          fullPath: itemRef.fullPath,
          bucket: meta.bucket || storageBucketName,
          sizeBytes: meta.size,
          contentType: meta.contentType || 'application/zip',
          updatedIso: meta.updated,
        };
      } catch {
        return {
          name: itemRef.name,
          fullPath: itemRef.fullPath,
          bucket: storageBucketName,
        };
      }
    })
  );

  rootZips.sort((a, b) => a.name.localeCompare(b.name));

  return {
    bucket: storageBucketName,
    rootZips,
    ignoredFolders,
    ignoredRootNonZipCount,
  };
}

/**
 * Fast preview of every PDF inside a Firebase Storage root `.zip` file using an HTTP Range
 * request on the ZIP's trailing Central Directory (~512 KB instead of downloading 150-350 MB!).
 */
export async function inspectRootZipEntriesFast(
  zipObj: StorageRootZipObject
): Promise<{ entries: string[]; method: 'range-central-dir' | 'full-zip' }> {
  if (!isEligibleRootZipPath(zipObj.fullPath)) {
    throw new Error(`Blocked by rule: "${zipObj.fullPath}" is not an eligible root ZIP file.`);
  }

  const fileRef = ref(storage, zipObj.fullPath);
  const downloadUrl = await getDownloadURL(fileRef);

  let sizeBytes = zipObj.sizeBytes ?? 0;
  if (!sizeBytes) {
    try {
      const meta = await getMetadata(fileRef);
      sizeBytes = meta.size;
    } catch {
      sizeBytes = 0;
    }
  }

  // Attempt ultra-fast Central Directory Range fetch (512 KB tail)
  if (sizeBytes > 0) {
    const tailBytes = Math.min(sizeBytes, 512 * 1024);
    const rangeStart = Math.max(0, sizeBytes - tailBytes);
    try {
      const res = await fetch(downloadUrl, {
        headers: {
          Range: `bytes=${rangeStart}-${sizeBytes - 1}`,
        },
      });
      if (res.ok || res.status === 206) {
        const buf = new Uint8Array(await res.arrayBuffer());
        const parsed = parseZipCentralDirectoryEntries(buf);
        if (!parsed.truncated && parsed.entries.length > 0) {
          return { entries: parsed.entries, method: 'range-central-dir' };
        }
      }
    } catch {
      // Fallback to full download if CORS strips Range header
    }
  }

  // Fallback: fetch full archive and inspect keys via JSZip
  const fullRes = await fetch(downloadUrl);
  if (!fullRes.ok) {
    throw new Error(`Unable to read root ZIP "${zipObj.name}" (HTTP ${fullRes.status}).`);
  }
  const archive = await JSZip.loadAsync(await fullRes.arrayBuffer());
  const entries = Object.keys(archive.files);
  return { entries, method: 'full-zip' };
}

export interface RootZipProcessProgress {
  phase: 'downloading' | 'unpacking' | 'uploading' | 'done';
  downloadPct: number;
  done: number;
  skippedExisting: number;
  failed: number;
  total: number;
  currentFileName: string;
}

export interface RootZipProcessResult {
  uploaded: number;
  skippedExisting: number;
  failed: number;
  deletedRootZip: boolean;
  errors: Array<{ fileName: string; error: string }>;
}

/**
 * Unpacks an eligible root `.zip` from Firebase Storage and uploads every selected PDF
 * into `materials/<subjectId>/<chapterId>/<materialId>_<safeName>.pdf`, saving ONLY
 * download URL + metadata + unique Admin serialCode to RTDB `materials_v2` & Firestore.
 */
export async function processRootZipAndUploadToMaterials(params: {
  zipObj: StorageRootZipObject;
  plans: ZipEntryPlan[];
  existingMaterialIds: Set<string>;
  skipAlreadyPublished: boolean;
  deleteRootZipAfterSuccess: boolean;
  uploadedBy: string;
  shouldStop: () => boolean;
  onProgress: (progress: RootZipProcessProgress) => void;
  onPlanStatus?: (planId: string, status: 'uploading' | 'published' | 'skipped' | 'error', errorMsg?: string) => void;
}): Promise<RootZipProcessResult> {
  const {
    zipObj,
    plans,
    existingMaterialIds,
    skipAlreadyPublished,
    deleteRootZipAfterSuccess,
    uploadedBy,
    shouldStop,
    onProgress,
    onPlanStatus,
  } = params;

  if (!isEligibleRootZipPath(zipObj.fullPath)) {
    throw new Error(`Rule violation: "${zipObj.fullPath}" is outside the Storage root or not a .zip file.`);
  }

  const selectedPlans = plans.filter((p) => p.selected);
  const total = selectedPlans.length;
  if (total === 0) {
    return { uploaded: 0, skippedExisting: 0, failed: 0, deletedRootZip: false, errors: [] };
  }

  onProgress({
    phase: 'downloading',
    downloadPct: 5,
    done: 0,
    skippedExisting: 0,
    failed: 0,
    total,
    currentFileName: zipObj.name,
  });

  const fileRef = ref(storage, zipObj.fullPath);
  const downloadUrl = await getDownloadURL(fileRef);
  const res = await fetch(downloadUrl);
  if (!res.ok) {
    throw new Error(`Failed to download root ZIP "${zipObj.name}" (HTTP ${res.status}).`);
  }

  // Stream response body so large 150-350 MB ZIPs report live download %
  const contentLength = Number(res.headers.get('content-length') || zipObj.sizeBytes || 0);
  let zipBuffer: ArrayBuffer;
  if (res.body && contentLength > 0) {
    const reader = res.body.getReader();
    const chunks: Uint8Array[] = [];
    let received = 0;
    while (true) {
      if (shouldStop()) {
        await reader.cancel();
        throw new Error('Download paused by admin.');
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        received += value.byteLength;
        const pct = Math.min(98, Math.max(5, Math.round((received / contentLength) * 100)));
        onProgress({
          phase: 'downloading',
          downloadPct: pct,
          done: 0,
          skippedExisting: 0,
          failed: 0,
          total,
          currentFileName: `${zipObj.name} (${(received / (1024 * 1024)).toFixed(1)} MB)`,
        });
      }
    }
    const merged = new Uint8Array(received);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    zipBuffer = merged.buffer;
  } else {
    zipBuffer = await res.arrayBuffer();
  }

  onProgress({
    phase: 'unpacking',
    downloadPct: 100,
    done: 0,
    skippedExisting: 0,
    failed: 0,
    total,
    currentFileName: `Unpacking ${zipObj.name}...`,
  });

  const archive = await JSZip.loadAsync(zipBuffer);

  let uploaded = 0;
  let skippedExisting = 0;
  let failed = 0;
  const errors: Array<{ fileName: string; error: string }> = [];

  const CONCURRENCY = 3;
  let nextIdx = 0;

  const worker = async () => {
    while (nextIdx < selectedPlans.length) {
      if (shouldStop()) return;
      const plan = selectedPlans[nextIdx];
      nextIdx += 1;

      if (skipAlreadyPublished && existingMaterialIds.has(plan.id)) {
        skippedExisting += 1;
        onPlanStatus?.(plan.id, 'skipped');
        onProgress({
          phase: 'uploading',
          downloadPct: 100,
          done: uploaded + skippedExisting + failed,
          skippedExisting,
          failed,
          total,
          currentFileName: plan.fileName,
        });
        continue;
      }

      const zipEntry = archive.file(plan.innerPath);
      if (!zipEntry) {
        failed += 1;
        const errText = `Entry not found inside ZIP: ${plan.innerPath}`;
        errors.push({ fileName: plan.fileName, error: errText });
        onPlanStatus?.(plan.id, 'error', errText);
        continue;
      }

      onPlanStatus?.(plan.id, 'uploading');
      onProgress({
        phase: 'uploading',
        downloadPct: 100,
        done: uploaded + skippedExisting + failed,
        skippedExisting,
        failed,
        total,
        currentFileName: plan.fileName,
      });

      try {
        const blob = await zipEntry.async('blob');
        const pdfFile = new File([blob], plan.fileName, { type: 'application/pdf' });
        await uploadPdfMaterialReliably({
          material: {
            id: plan.id,
            serialCode: plan.serialCode,
            title: plan.cleanTitle,
            slug: plan.slug,
            seoSlug: plan.slug,
            seoDescription: `${plan.cleanTitle} (${plan.subjectName} — ${plan.chapterName}) on Prepskm 2026–27 Blueprint`,
            isPublished: true,
            subjectId: plan.subjectId,
            chapterId: plan.chapterId,
            sectionName: plan.resourceType,
            resourceType: plan.resourceType,
            mediaType: 'pdf',
            cohorts: plan.cohorts,
            fileName: plan.fileName,
            fileSizeBytes: pdfFile.size,
            mimeType: 'application/pdf',
            description: `Mapped from root ZIP "${zipObj.name}" (${plan.innerPath})`,
            uploadedBy,
          },
          file: pdfFile,
        });

        uploaded += 1;
        existingMaterialIds.add(plan.id);
        onPlanStatus?.(plan.id, 'published');
      } catch (err) {
        failed += 1;
        const errMsg = err instanceof Error ? err.message : 'Upload failed';
        errors.push({ fileName: plan.fileName, error: errMsg });
        onPlanStatus?.(plan.id, 'error', errMsg);
      }

      onProgress({
        phase: 'uploading',
        downloadPct: 100,
        done: uploaded + skippedExisting + failed,
        skippedExisting,
        failed,
        total,
        currentFileName: plan.fileName,
      });
    }
  };

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, selectedPlans.length) }, () => worker()));

  let deletedRootZip = false;
  if (deleteRootZipAfterSuccess && failed === 0 && !shouldStop()) {
    try {
      await deleteObject(fileRef);
      deletedRootZip = true;
    } catch {
      deletedRootZip = false;
    }
  }

  onProgress({
    phase: 'done',
    downloadPct: 100,
    done: uploaded + skippedExisting + failed,
    skippedExisting,
    failed,
    total,
    currentFileName: zipObj.name,
  });

  return {
    uploaded,
    skippedExisting,
    failed,
    deletedRootZip,
    errors,
  };
}
