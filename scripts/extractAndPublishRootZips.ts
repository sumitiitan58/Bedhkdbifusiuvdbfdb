import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
  filterRootZipObjects,
  planRootZipArchiveMapping,
  type ZipEntryPlan,
} from '../src/utils/storageRootZipMapper';
import {
  ALL_MASTER_2026_27_NON_JEE_CHAPTERS,
  MASTER_2026_27_SUBJECTS,
} from '../src/data/masterCurriculum2026_27';
import { JEE_2027_PCM_CHAPTERS } from '../src/data/jee2027PcmSyllabus';

const BUCKET = 'gen-lang-client-0125433687.firebasestorage.app';
const RTDB_URL = 'https://gen-lang-client-0125433687-default-rtdb.firebaseio.com';
const RTDB_MATERIALS_PATH = 'materials_v2';
const WORK_DIR = '/tmp/prepskm_root_zip_extract';
const CONCURRENCY = 24;
const RTDB_FLUSH_BATCH = 80;

const SUBJECTS = MASTER_2026_27_SUBJECTS;
const CHAPTERS = [...ALL_MASTER_2026_27_NON_JEE_CHAPTERS, ...JEE_2027_PCM_CHAPTERS];

function sanitizeRtdbKey(id: string): string {
  return id.replace(/[.#$/\[\]]/g, '_').slice(0, 128);
}

async function fetchWithRetry(
  url: string,
  init: RequestInit = {},
  attempts = 4,
  timeoutMs = 30_000
): Promise<Response> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i += 1) {
    try {
      const res = await fetch(url, {
        ...init,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 429 && res.status !== 408)) {
        return res;
      }
      lastErr = new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 180)}`);
    } catch (err) {
      lastErr = err;
    }
    await new Promise((r) => setTimeout(r, 400 * Math.pow(2, i)));
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

async function listRootZips(): Promise<Array<{ name: string; sizeBytes: number }>> {
  const url = `https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o?delimiter=%2F`;
  const res = await fetchWithRetry(url);
  if (!res.ok) throw new Error(`Failed to list root Storage items: HTTP ${res.status}`);
  const data = (await res.json()) as {
    items?: Array<{ name: string }>;
    prefixes?: string[];
  };
  const eligible = filterRootZipObjects(
    (data.items ?? []).map((item) => ({ name: item.name, fullPath: item.name }))
  );

  const enriched: Array<{ name: string; sizeBytes: number }> = [];
  for (const item of eligible) {
    const metaRes = await fetchWithRetry(
      `https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o/${encodeURIComponent(item.name)}`
    );
    const meta = (await metaRes.json()) as { size?: string };
    enriched.push({ name: item.name, sizeBytes: Number(meta.size || 0) });
  }
  return enriched.sort((a, b) => a.name.localeCompare(b.name));
}

async function loadExistingRtdbState(): Promise<{
  existingIds: Set<string>;
  usedSerialCodes: Set<string>;
}> {
  const res = await fetchWithRetry(`${RTDB_URL}/${RTDB_MATERIALS_PATH}.json`);
  if (!res.ok) {
    throw new Error(`Failed to read RTDB ${RTDB_MATERIALS_PATH}: HTTP ${res.status}`);
  }
  const data = (await res.json()) as Record<string, { id?: string; serialCode?: string }> | null;
  const existingIds = new Set<string>();
  const usedSerialCodes = new Set<string>();
  if (data && typeof data === 'object') {
    for (const [key, rec] of Object.entries(data)) {
      if (rec?.id) existingIds.add(rec.id);
      existingIds.add(key);
      if (rec?.serialCode) usedSerialCodes.add(rec.serialCode.toUpperCase());
    }
  }
  return { existingIds, usedSerialCodes };
}

async function downloadRootZipToDisk(zipName: string, destFile: string): Promise<void> {
  const url = `https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o/${encodeURIComponent(zipName)}?alt=media`;
  const res = await fetchWithRetry(url, {}, 3, 180_000);
  if (!res.ok || !res.body) {
    throw new Error(`Failed to download ${zipName}: HTTP ${res.status}`);
  }
  await fsp.mkdir(path.dirname(destFile), { recursive: true });
  const nodeStream = Readable.fromWeb(res.body as unknown as Parameters<typeof Readable.fromWeb>[0]);
  await pipeline(nodeStream, fs.createWriteStream(destFile));
}

function listZipEntriesViaUnzip(zipFile: string): string[] {
  const out = execFileSync('unzip', ['-Z1', zipFile], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return out
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function extractZipToDir(zipFile: string, outDir: string): void {
  fs.mkdirSync(outDir, { recursive: true });
  execFileSync('unzip', ['-qq', '-o', zipFile, '-d', outDir], {
    maxBuffer: 64 * 1024 * 1024,
  });
}

async function uploadPdfBytesToStorage(
  storagePath: string,
  pdfBuffer: Buffer
): Promise<{ fileUrl: string; sizeBytes: number }> {
  const uploadUrl = `https://firebasestorage.googleapis.com/v0/b/${BUCKET}/o?uploadType=media&name=${encodeURIComponent(storagePath)}`;
  const res = await fetchWithRetry(uploadUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/pdf',
    },
    body: new Uint8Array(pdfBuffer),
  });
  if (!res.ok) {
    throw new Error(`Storage upload failed (${res.status}): ${(await res.text()).slice(0, 180)}`);
  }
  const meta = (await res.json()) as {
    name: string;
    bucket?: string;
    downloadTokens?: string;
    size?: string;
  };
  const token = (meta.downloadTokens || '').split(',')[0]?.trim();
  const bucketName = meta.bucket || BUCKET;
  const fileUrl = token
    ? `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encodeURIComponent(meta.name)}?alt=media&token=${encodeURIComponent(token)}`
    : `https://firebasestorage.googleapis.com/v0/b/${bucketName}/o/${encodeURIComponent(meta.name)}?alt=media`;

  return {
    fileUrl,
    sizeBytes: Number(meta.size || pdfBuffer.byteLength),
  };
}

async function flushRtdbBatch(batch: Record<string, Record<string, unknown>>): Promise<void> {
  const keys = Object.keys(batch);
  if (keys.length === 0) return;
  const res = await fetchWithRetry(`${RTDB_URL}/${RTDB_MATERIALS_PATH}.json`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(batch),
  });
  if (!res.ok) {
    throw new Error(`RTDB PATCH failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  }
}

async function processSingleZip(
  zipInfo: { name: string; sizeBytes: number },
  existingIds: Set<string>,
  usedSerialCodes: Set<string>
): Promise<{ uploaded: number; skippedExisting: number; failed: number; totalMapped: number }> {
  const t0 = Date.now();
  const safeBase = zipInfo.name.replace(/[^a-zA-Z0-9._-]+/g, '_');
  const zipFile = path.join(WORK_DIR, safeBase);
  const extractDir = path.join(WORK_DIR, `${safeBase}_extracted`);

  await fsp.rm(zipFile, { force: true });
  await fsp.rm(extractDir, { recursive: true, force: true });

  console.log(`\n=== [${zipInfo.name}] Downloading (${(zipInfo.sizeBytes / (1024 * 1024)).toFixed(1)} MB) ===`);
  await downloadRootZipToDisk(zipInfo.name, zipFile);

  const entryPaths = listZipEntriesViaUnzip(zipFile);
  const summary = planRootZipArchiveMapping({
    zipName: zipInfo.name,
    entryPaths,
    subjects: SUBJECTS,
    chapters: CHAPTERS,
    existingSerials: usedSerialCodes,
  });

  // Reserve all generated serial codes so subsequent ZIPs never collide
  for (const plan of summary.plans) {
    usedSerialCodes.add(plan.serialCode.toUpperCase());
  }

  console.log(
    `Mapped ${summary.mappedCount}/${entryPaths.length} entries | Track=${summary.detectedTrack} | High=${summary.highConfidenceCount} | Med=${summary.mediumConfidenceCount} | Review=${summary.reviewCount} | SkippedNonPdf=${summary.skippedCount}`
  );

  const pendingPlans: ZipEntryPlan[] = [];
  let skippedExisting = 0;
  for (const plan of summary.plans) {
    if (existingIds.has(plan.id) || existingIds.has(sanitizeRtdbKey(plan.id))) {
      skippedExisting += 1;
    } else {
      pendingPlans.push(plan);
    }
  }

  if (pendingPlans.length === 0) {
    console.log(`All ${summary.mappedCount} PDFs from ${zipInfo.name} are already published! Skipping.`);
    await fsp.rm(zipFile, { force: true });
    return { uploaded: 0, skippedExisting, failed: 0, totalMapped: summary.mappedCount };
  }

  console.log(`Extracting ${pendingPlans.length} PDFs to disk (skipping ${skippedExisting} already published)...`);
  extractZipToDir(zipFile, extractDir);

  let uploaded = 0;
  let failed = 0;
  const failures: Array<{ file: string; err: string }> = [];
  let pendingBatch: Record<string, Record<string, unknown>> = {};
  let pendingCount = 0;
  let flushChain = Promise.resolve();

  const enqueueRtdbRecord = (key: string, payload: Record<string, unknown>, force = false) => {
    if (key) {
      pendingBatch[key] = payload;
      pendingCount += 1;
    }
    if (force || pendingCount >= RTDB_FLUSH_BATCH) {
      const toFlush = pendingBatch;
      pendingBatch = {};
      pendingCount = 0;
      flushChain = flushChain.then(() => flushRtdbBatch(toFlush));
    }
  };

  let cursor = 0;
  const worker = async () => {
    while (cursor < pendingPlans.length) {
      const idx = cursor;
      cursor += 1;
      const plan = pendingPlans[idx];

      try {
        const diskPath = path.join(extractDir, plan.innerPath);
        const buf = await fsp.readFile(diskPath);
        if (buf.byteLength === 0) {
          throw new Error('Empty PDF (0 bytes)');
        }

        const { fileUrl, sizeBytes } = await uploadPdfBytesToStorage(plan.targetStoragePath, buf);
        const nowIso = new Date().toISOString();
        const key = sanitizeRtdbKey(plan.id);

        const record: Record<string, unknown> = {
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
          fileUrl,
          storagePath: plan.targetStoragePath,
          fileName: plan.fileName,
          fileSizeBytes: sizeBytes,
          mimeType: 'application/pdf',
          description: `${plan.subjectName} — ${plan.chapterName} (${plan.resourceType})`,
          uploadedBy: 'sumitk31207@gmail.com',
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
        };

        enqueueRtdbRecord(key, record);
        existingIds.add(plan.id);
        uploaded += 1;

        if (uploaded % 100 === 0 || uploaded === pendingPlans.length) {
          const secs = ((Date.now() - t0) / 1000).toFixed(1);
          console.log(`  Progress [${zipInfo.name}]: ${uploaded}/${pendingPlans.length} uploaded (${failed} failed) [${secs}s]`);
        }
      } catch (err) {
        failed += 1;
        const msg = err instanceof Error ? err.message : String(err);
        failures.push({ file: plan.innerPath, err: msg });
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, pendingPlans.length) }, () => worker()));
  enqueueRtdbRecord('', {}, true);
  await flushChain;

  // Clean up temporary files immediately
  await fsp.rm(zipFile, { force: true });
  await fsp.rm(extractDir, { recursive: true, force: true });

  const totalSecs = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(
    `DONE [${zipInfo.name}] in ${totalSecs}s -> Uploaded=${uploaded}, SkippedExisting=${skippedExisting}, Failed=${failed}`
  );
  if (failures.length > 0) {
    console.log('Sample failures:', failures.slice(0, 10));
  }

  return { uploaded, skippedExisting, failed, totalMapped: summary.mappedCount };
}

async function main() {
  const filterArgs = process.argv.slice(2);
  await fsp.mkdir(WORK_DIR, { recursive: true });

  const rootZips = await listRootZips();
  console.log(`Found ${rootZips.length} eligible root ZIP files in ${BUCKET}:`);
  for (const z of rootZips) {
    console.log(`  - ${z.name} (${(z.sizeBytes / (1024 * 1024)).toFixed(1)} MB)`);
  }

  const { existingIds, usedSerialCodes } = await loadExistingRtdbState();
  console.log(`Existing RTDB materials_v2 count: ${existingIds.size} (${usedSerialCodes.size} serial codes reserved)`);

  const targetZips =
    filterArgs.length > 0
      ? rootZips.filter((z) =>
          filterArgs.some((arg) => z.name.toLowerCase().includes(arg.toLowerCase()))
        )
      : rootZips;

  let grandUploaded = 0;
  let grandSkipped = 0;
  let grandFailed = 0;

  for (const zipInfo of targetZips) {
    const res = await processSingleZip(zipInfo, existingIds, usedSerialCodes);
    grandUploaded += res.uploaded;
    grandSkipped += res.skippedExisting;
    grandFailed += res.failed;
  }

  console.log(
    `\n=== BATCH SUMMARY: Uploaded=${grandUploaded} | SkippedExisting=${grandSkipped} | Failed=${grandFailed} ===`
  );
  if (grandFailed > 0) {
    process.exit(1);
  }
  process.exit(0);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
