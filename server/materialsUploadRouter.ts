import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import express, { type Request, type Response, type Router } from 'express';
import { verifyAdminFirebaseBearerToken } from './ingestion/ingestionRouter';

const UPLOADS_ROOT = path.resolve(process.cwd(), '.prepskm-uploads');
const PDF_STORAGE_DIR = path.resolve(UPLOADS_ROOT, 'materials');
const CATALOG_FILE_PATH = path.resolve(UPLOADS_ROOT, 'materials-catalog.json');
const MAX_PDF_BYTES = 50 * 1024 * 1024; // 50 MB per PDF
const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{3,128}$/;

export interface ServerMaterialRecord {
  id: string;
  title: string;
  slug: string;
  seoSlug: string;
  seoDescription: string;
  isPublished: boolean;
  subjectId: string;
  chapterId: string;
  sectionName: string;
  resourceType: string;
  mediaType: 'pdf' | 'video' | 'image' | 'link';
  cohorts: string[];
  fileUrl: string;
  thumbnailUrl?: string;
  storagePath?: string;
  fileName?: string;
  fileSizeBytes?: number;
  mimeType?: string;
  durationMinutes?: number;
  seoKeywords?: string;
  description?: string;
  uploadedBy?: string;
  createdAtIso: string;
  updatedAtIso: string;
}

function ensureStorageDirs(): void {
  fs.mkdirSync(PDF_STORAGE_DIR, { recursive: true });
}

function sanitizeId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);
  if (!SAFE_ID_REGEX.test(cleaned)) return null;
  return cleaned;
}

function resolveConfinedPdfPath(materialId: string): string | null {
  const safeId = sanitizeId(materialId);
  if (!safeId) return null;
  const resolved = path.resolve(PDF_STORAGE_DIR, `${safeId}.pdf`);
  if (!resolved.startsWith(PDF_STORAGE_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

function readCatalog(): ServerMaterialRecord[] {
  ensureStorageDirs();
  if (!fs.existsSync(CATALOG_FILE_PATH)) return [];
  try {
    const raw = fs.readFileSync(CATALOG_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ServerMaterialRecord[]) : [];
  } catch {
    return [];
  }
}

function writeCatalogAtomic(records: ServerMaterialRecord[]): void {
  ensureStorageDirs();
  const tmpPath = path.resolve(
    UPLOADS_ROOT,
    `materials-catalog.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`
  );
  fs.writeFileSync(tmpPath, JSON.stringify(records, null, 2), 'utf8');
  fs.renameSync(tmpPath, CATALOG_FILE_PATH);
}

function upsertCatalogRecord(record: ServerMaterialRecord): ServerMaterialRecord {
  const list = readCatalog();
  const idx = list.findIndex((item) => item.id === record.id);
  if (idx >= 0) {
    const merged: ServerMaterialRecord = {
      ...list[idx],
      ...record,
      createdAtIso: list[idx].createdAtIso || record.createdAtIso,
      updatedAtIso: new Date().toISOString(),
    };
    list[idx] = merged;
    writeCatalogAtomic(list);
    return merged;
  }
  list.unshift(record);
  writeCatalogAtomic(list);
  return record;
}

function removeCatalogRecord(materialId: string): boolean {
  const list = readCatalog();
  const next = list.filter((item) => item.id !== materialId);
  if (next.length === list.length) return false;
  writeCatalogAtomic(next);
  return true;
}

function sanitizeFileNameForHeader(name?: string): string {
  const base = (name || 'document.pdf')
    .replace(/[^a-zA-Z0-9._ -]/g, '_')
    .trim()
    .slice(0, 120);
  return base.toLowerCase().endsWith('.pdf') ? base : `${base || 'document'}.pdf`;
}

function decodeMetaHeader(rawHeader: string | string[] | undefined): Record<string, unknown> {
  const value = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
  if (!value || typeof value !== 'string') return {};
  try {
    const jsonStr = Buffer.from(value.trim(), 'base64').toString('utf8');
    const parsed = JSON.parse(jsonStr);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function normalizeMaterialRecord(
  meta: Record<string, unknown>,
  materialId: string,
  fileUrl: string,
  fileSizeBytes: number | undefined,
  adminUid: string
): ServerMaterialRecord {
  const nowIso = new Date().toISOString();
  const titleRaw = typeof meta.title === 'string' && meta.title.trim() ? meta.title.trim() : 'Study Material';
  const slugRaw =
    typeof meta.slug === 'string' && meta.slug.trim()
      ? meta.slug.trim()
      : titleRaw
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || materialId;
  const cohortsRaw = Array.isArray(meta.cohorts)
    ? meta.cohorts.map((c) => String(c).trim()).filter(Boolean).slice(0, 30)
    : ['class-11-jee', 'class-12-jee', 'jee-dropper'];

  const safeSection =
    typeof meta.sectionName === 'string' && meta.sectionName.trim()
      ? meta.sectionName.trim().slice(0, 80)
      : 'Short Notes';

  const mediaTypeRaw = String(meta.mediaType || 'pdf');
  const mediaType: ServerMaterialRecord['mediaType'] =
    mediaTypeRaw === 'video' || mediaTypeRaw === 'image' || mediaTypeRaw === 'link'
      ? mediaTypeRaw
      : 'pdf';

  return {
    id: materialId,
    title: titleRaw.slice(0, 200),
    slug: slugRaw.slice(0, 140),
    seoSlug: (typeof meta.seoSlug === 'string' && meta.seoSlug.trim() ? meta.seoSlug.trim() : slugRaw).slice(0, 140),
    seoDescription: (
      typeof meta.seoDescription === 'string' && meta.seoDescription.trim()
        ? meta.seoDescription.trim()
        : `${titleRaw} — free chapter-wise ${safeSection} PDF on Prepskm.`
    ).slice(0, 320),
    isPublished: meta.isPublished !== false,
    subjectId: sanitizeId(meta.subjectId) ?? 'subj-physics',
    chapterId: sanitizeId(meta.chapterId) ?? 'ch-phy-basic-maths',
    sectionName: safeSection,
    resourceType:
      typeof meta.resourceType === 'string' && meta.resourceType.trim()
        ? meta.resourceType.trim().slice(0, 80)
        : safeSection,
    mediaType,
    cohorts: cohortsRaw.length > 0 ? cohortsRaw : ['class-11-jee', 'class-12-jee', 'jee-dropper'],
    fileUrl,
    ...(typeof meta.thumbnailUrl === 'string' && meta.thumbnailUrl.trim()
      ? { thumbnailUrl: meta.thumbnailUrl.trim().slice(0, 290000) }
      : {}),
    ...(typeof meta.storagePath === 'string' && meta.storagePath.trim()
      ? { storagePath: meta.storagePath.trim().slice(0, 500) }
      : {}),
    ...(typeof meta.fileName === 'string' && meta.fileName.trim()
      ? { fileName: meta.fileName.trim().slice(0, 255) }
      : {}),
    ...(fileSizeBytes !== undefined ? { fileSizeBytes } : {}),
    mimeType:
      typeof meta.mimeType === 'string' && meta.mimeType.trim()
        ? meta.mimeType.trim().slice(0, 120)
        : 'application/pdf',
    ...(typeof meta.durationMinutes === 'number' && Number.isFinite(meta.durationMinutes)
      ? { durationMinutes: Math.max(0, Math.min(600, Math.round(meta.durationMinutes))) }
      : {}),
    ...(typeof meta.seoKeywords === 'string' && meta.seoKeywords.trim()
      ? { seoKeywords: meta.seoKeywords.trim().slice(0, 300) }
      : {}),
    ...(typeof meta.description === 'string' && meta.description.trim()
      ? { description: meta.description.trim().slice(0, 600) }
      : {}),
    uploadedBy: (typeof meta.uploadedBy === 'string' && meta.uploadedBy.trim()) || adminUid,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
}

export function createMaterialsUploadRouter(): Router {
  const router = express.Router();
  ensureStorageDirs();

  // Public catalog read — every student & guest immediately sees all uploaded PDFs
  router.get('/catalog', (_req: Request, res: Response) => {
    const materials = readCatalog();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, materials });
  });

  // Public PDF file streaming — inline viewer + direct download
  router.get('/file/:id', (req: Request, res: Response) => {
    const safeId = sanitizeId(req.params.id);
    if (!safeId) {
      res.status(400).json({ ok: false, error: 'Invalid material ID.' });
      return;
    }

    const pdfPath = resolveConfinedPdfPath(safeId);
    if (!pdfPath || !fs.existsSync(pdfPath)) {
      res.status(404).json({ ok: false, error: 'Uploaded PDF file not found.' });
      return;
    }

    const stat = fs.statSync(pdfPath);
    const record = readCatalog().find((m) => m.id === safeId);
    const downloadName = sanitizeFileNameForHeader(record?.fileName || record?.title || `${safeId}.pdf`);

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Content-Disposition', `inline; filename="${downloadName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    const stream = fs.createReadStream(pdfPath);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.status(500).json({ ok: false, error: 'Failed to read PDF file.' });
      }
    });
    stream.pipe(res);
  });

  // Direct raw binary PDF upload (zero base64 bloat, up to 50 MB, fast & quota-free)
  router.post(
    '/upload-pdf',
    express.raw({
      type: ['application/pdf', 'application/octet-stream'],
      limit: '50mb',
    }),
    async (req: Request, res: Response) => {
      try {
        const authCheck = await verifyAdminFirebaseBearerToken(req.headers.authorization);
        if (!authCheck.ok) {
          res.status(authCheck.status).json({ ok: false, error: authCheck.error });
          return;
        }

        const pdfBuffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (pdfBuffer.length === 0) {
          res.status(400).json({ ok: false, error: 'Uploaded PDF file is empty (0 bytes).' });
          return;
        }
        if (pdfBuffer.length > MAX_PDF_BYTES) {
          res.status(413).json({
            ok: false,
            error: `PDF exceeds maximum 50 MB server limit (${(pdfBuffer.length / (1024 * 1024)).toFixed(1)} MB).`,
          });
          return;
        }

        // Validate PDF magic signature (%PDF-)
        const headerSig = pdfBuffer.subarray(0, 5).toString('ascii');
        if (headerSig !== '%PDF-') {
          res.status(400).json({
            ok: false,
            error: 'Invalid file format. Please upload a valid .pdf document.',
          });
          return;
        }

        const meta = decodeMetaHeader(req.headers['x-prepskm-material-meta']);
        const materialId =
          sanitizeId(meta.id) ??
          `mat-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
        const pdfPath = resolveConfinedPdfPath(materialId);
        if (!pdfPath) {
          res.status(400).json({ ok: false, error: 'Invalid material ID for PDF upload.' });
          return;
        }

        // Write PDF atomically so partial reads never occur
        const tmpPdfPath = `${pdfPath}.${crypto.randomBytes(4).toString('hex')}.tmp`;
        fs.writeFileSync(tmpPdfPath, pdfBuffer);
        fs.renameSync(tmpPdfPath, pdfPath);

        const fileUrl = `/api/materials/file/${materialId}`;
        const record = normalizeMaterialRecord(
          meta,
          materialId,
          fileUrl,
          pdfBuffer.length,
          authCheck.uid
        );
        const saved = upsertCatalogRecord(record);

        res.status(200).json({
          ok: true,
          material: saved,
          fileUrl,
          fileSizeBytes: pdfBuffer.length,
        });
      } catch (err) {
        res.status(500).json({
          ok: false,
          error: err instanceof Error ? err.message : 'PDF upload failed on the server.',
        });
      }
    }
  );

  // Upsert URL-only or edited material metadata on server catalog (admin only)
  router.post('/catalog', async (req: Request, res: Response) => {
    try {
      const authCheck = await verifyAdminFirebaseBearerToken(req.headers.authorization);
      if (!authCheck.ok) {
        res.status(authCheck.status).json({ ok: false, error: authCheck.error });
        return;
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      const materialId =
        sanitizeId(body.id) ?? `mat-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
      const rawUrl = typeof body.fileUrl === 'string' ? body.fileUrl.trim() : '';
      if (!rawUrl || /^javascript:/i.test(rawUrl)) {
        res.status(400).json({ ok: false, error: 'A valid fileUrl is required.' });
        return;
      }

      const record = normalizeMaterialRecord(
        body,
        materialId,
        rawUrl.slice(0, 740000),
        typeof body.fileSizeBytes === 'number' ? body.fileSizeBytes : undefined,
        authCheck.uid
      );
      const saved = upsertCatalogRecord(record);
      res.status(200).json({ ok: true, material: saved });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Could not save material metadata.',
      });
    }
  });

  // Admin delete material & stored PDF
  router.delete('/:id', async (req: Request, res: Response) => {
    try {
      const authCheck = await verifyAdminFirebaseBearerToken(req.headers.authorization);
      if (!authCheck.ok) {
        res.status(authCheck.status).json({ ok: false, error: authCheck.error });
        return;
      }

      const safeId = sanitizeId(req.params.id);
      if (!safeId) {
        res.status(400).json({ ok: false, error: 'Invalid material ID.' });
        return;
      }

      const removed = removeCatalogRecord(safeId);
      const pdfPath = resolveConfinedPdfPath(safeId);
      if (pdfPath && fs.existsSync(pdfPath)) {
        try {
          fs.unlinkSync(pdfPath);
        } catch {
          // ignore cleanup failure
        }
      }

      res.status(200).json({ ok: true, removed });
    } catch (err) {
      res.status(500).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Failed to delete material.',
      });
    }
  });

  return router;
}
