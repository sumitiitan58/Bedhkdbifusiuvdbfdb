import { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileUp,
  GitMerge,
  Link2,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ReusableButton } from '../ReusableButton';
import { useAuth } from '../../context/AuthContext';
import { usePlatformData } from '../../context/PlatformDataContext';
import { makeSafeDocId } from '../../services/firestoreService';
import {
  saveUrlMaterialReliably,
  uploadPdfMaterialReliably,
} from '../../utils/serverPdfUpload';
import { generateNextPdfSerialCode, normalizeSerialCode } from '../../utils/pdfSerialNumber';
import { expandWithDropperMirror, isAuthorizedAdminEmail } from '../../utils/cohortSync';
import { getChapterDisplayBadge } from '../../data/jee2027PcmSyllabus';
import { generateCleanSlug, stripChapterNumberPrefix } from '../../utils/seoHelpers';
import { playClick, playSuccess } from '../../utils/soundEffects';
import type { ChapterRecord, StudentCohortId } from '../../types';

export type InlinePdfCategory =
  | 'Notes'
  | 'Mindmaps'
  | 'DPPs'
  | 'Short Notes'
  | 'Formula Sheets'
  | 'Mind Maps'
  | 'Chapter PYQs'
  | 'Chapter DPPs';

const ALL_PDF_CATEGORIES: Array<{ value: InlinePdfCategory; label: string; hint: string }> = [
  { value: 'Notes', label: 'Notes', hint: 'Latest chapter notes PDF' },
  { value: 'Mindmaps', label: 'Mindmaps', hint: 'Visual chapter mindmap PDF' },
  { value: 'DPPs', label: 'DPPs', hint: 'Daily practice problem sheet PDF' },
  { value: 'Formula Sheets', label: 'Formula Sheets', hint: 'Single-sheet / quick formulas PDF' },
  { value: 'Chapter PYQs', label: 'Chapter PYQs', hint: 'Previous years questions & solutions PDF' },
];

const COHORT_LABELS: Record<string, string> = {
  'class-11-jee': 'Class 11 JEE',
  'class-12-jee': 'Class 12 JEE',
  'jee-dropper': 'JEE Dropper',
  'class-11-neet': 'Class 11 NEET',
  'class-12-neet': 'Class 12 NEET',
  'neet-dropper': 'NEET Dropper',
  'class-11-cbse': 'Class 11 CBSE',
  'class-12-cbse': 'Class 12 CBSE',
  'class-11-bseb': 'Class 11 BSEB',
  'class-12-bseb': 'Class 12 BSEB',
};

function formatCohortLabel(id: string): string {
  return COHORT_LABELS[id] ?? id.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function titleFromFilename(fileName: string): string {
  return fileName
    .replace(/\.[^/.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface ChapterAddPdfModalProps {
  chapter: ChapterRecord;
  subjectName: string;
  activeCohort: StudentCohortId | 'all';
  defaultCategory?: InlinePdfCategory;
  onClose: () => void;
  onSuccess?: (message: string) => void;
}

export function ChapterAddPdfModal({
  chapter,
  subjectName,
  activeCohort,
  defaultCategory = 'Notes',
  onClose,
  onSuccess,
}: ChapterAddPdfModalProps) {
  const { firebaseUser, isAdmin } = useAuth();
  const { materials: existingMaterials } = usePlatformData();
  const cleanChapterName = stripChapterNumberPrefix(chapter.name);
  const categoryOptions = ALL_PDF_CATEGORIES;
  const normalizedDefaultCategory: InlinePdfCategory =
    defaultCategory === 'Short Notes'
      ? 'Notes'
      : defaultCategory === 'Mind Maps'
        ? 'Mindmaps'
        : defaultCategory === 'Chapter DPPs'
          ? 'DPPs'
          : defaultCategory;
  const badge = getChapterDisplayBadge(chapter, activeCohort);

  const syncPreview = useMemo(() => {
    const base: StudentCohortId[] =
      activeCohort && activeCohort !== 'all'
        ? [activeCohort]
        : chapter.cohorts.length > 0
          ? [...chapter.cohorts]
          : ['class-12-jee'];
    return expandWithDropperMirror(base, chapter.cohorts);
  }, [activeCohort, chapter.cohorts]);

  const suggestedSerial = useMemo(
    () =>
      generateNextPdfSerialCode({
        subjectId: chapter.subjectId,
        subjectName,
        cohorts: syncPreview.cohorts,
        existingSerials: existingMaterials.map((m) => m.serialCode ?? '').filter(Boolean),
      }),
    [chapter.subjectId, subjectName, syncPreview.cohorts, existingMaterials]
  );

  const [category, setCategory] = useState<InlinePdfCategory>(normalizedDefaultCategory);
  const [title, setTitle] = useState(`${cleanChapterName} — ${normalizedDefaultCategory}`);
  const [serialCode, setSerialCode] = useState(suggestedSerial);
  const [description, setDescription] = useState('');
  const [sourceMode, setSourceMode] = useState<'file' | 'url'>('file');
  const [file, setFile] = useState<File | null>(null);
  const [directUrl, setDirectUrl] = useState('');
  const [uploadPct, setUploadPct] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const authorizedEmail = isAdmin && isAuthorizedAdminEmail(firebaseUser?.email);

  if (!authorizedEmail) {
    return null;
  }

  const handleFileChange = (picked: File | null) => {
    setFile(picked);
    setError(null);
    if (picked) {
      const inferred = titleFromFilename(picked.name);
      if (inferred) {
        setTitle(inferred);
      }
    }
  };

  const handleCategoryChange = (next: InlinePdfCategory) => {
    playClick();
    setCategory(next);
    if (!file) {
      setTitle(`${cleanChapterName} — ${next}`);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authorizedEmail) {
      setError('Unauthorized account. Only authorized Admin Gmail accounts can upload PDFs.');
      return;
    }
    if (!title.trim()) {
      setError('Please enter a title for the PDF.');
      return;
    }
    if (sourceMode === 'file' && !file) {
      setError('Please select a PDF file from your device.');
      return;
    }
    if (sourceMode === 'url' && !directUrl.trim()) {
      setError('Please paste a valid PDF URL.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setUploadPct(15);

    try {
      const materialId = makeSafeDocId('mat');
      const cleanSlug = generateCleanSlug(title.trim(), 'material');
      const autoDesc = (
        description.trim() ||
        `Download ${title.trim()} (${category}) for ${cleanChapterName} (${subjectName}) on Prepskm.`
      ).slice(0, 300);

      const finalSerialCode = normalizeSerialCode(serialCode) || suggestedSerial;

      if (sourceMode === 'file' && file) {
        await uploadPdfMaterialReliably({
          material: {
            id: materialId,
            serialCode: finalSerialCode,
            title: title.trim(),
            slug: cleanSlug,
            seoSlug: cleanSlug,
            seoDescription: autoDesc,
            isPublished: true,
            subjectId: chapter.subjectId,
            chapterId: chapter.id,
            sectionName: category,
            resourceType: category,
            mediaType: 'pdf',
            cohorts: syncPreview.cohorts,
            fileName: file.name,
            fileSizeBytes: file.size,
            mimeType: file.type || 'application/pdf',
            description: description.trim() || undefined,
            uploadedBy: firebaseUser?.uid,
          },
          file,
          isEdit: false,
          onProgress: setUploadPct,
        });
      } else {
        setUploadPct(65);
        await saveUrlMaterialReliably({
          material: {
            id: materialId,
            serialCode: finalSerialCode,
            title: title.trim(),
            slug: cleanSlug,
            seoSlug: cleanSlug,
            seoDescription: autoDesc,
            isPublished: true,
            subjectId: chapter.subjectId,
            chapterId: chapter.id,
            sectionName: category,
            resourceType: category,
            mediaType: 'pdf',
            cohorts: syncPreview.cohorts,
            fileUrl: directUrl.trim(),
            mimeType: 'application/pdf',
            description: description.trim() || undefined,
            uploadedBy: firebaseUser?.uid,
          },
          isEdit: false,
        });
      }

      setUploadPct(100);
      playSuccess();
      const mirrorSummary =
        syncPreview.mirroredLabels.length > 0
          ? ` (Auto-synced to ${syncPreview.mirroredLabels.join(', ')})`
          : '';
      onSuccess?.(`Published "${title.trim()}" [${finalSerialCode}] into ${cleanChapterName}${mirrorSummary}`);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload PDF. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="chapter-add-pdf-title"
    >
      <div
        data-testid="chapter-add-pdf-modal"
        className="w-full max-w-xl rounded-2xl bg-[#0B1221] border border-sky-400/25 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-slate-800 flex items-start justify-between gap-3 bg-[#090F1D]">
          <div className="space-y-1 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              Admin Verified · {firebaseUser?.email}
            </div>
            <h2
              id="chapter-add-pdf-title"
              className="font-display text-lg font-bold text-white truncate"
            >
              Add PDF to {badge.primaryBadge} · {cleanChapterName}
            </h2>
            <p className="text-xs text-slate-400">
              {subjectName} · Master 5-Section Pipeline · Auto-Sync + Unique Serial Number
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Add PDF modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
          {/* Auto-Sync Mirroring Indicator */}
          <div className="rounded-xl border border-sky-500/25 bg-sky-950/25 px-3.5 py-2.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-sky-300">
              <span className="inline-flex items-center gap-2">
                <GitMerge className="w-4 h-4 shrink-0 text-sky-400" />
                <span>Automatic Class 11/12 ↔ Dropper Sync Active</span>
              </span>
              <span className="px-2 py-0.5 rounded bg-violet-500/20 border border-violet-400/35 font-mono text-[11px] font-bold text-violet-200">
                SN: {normalizeSerialCode(serialCode) || suggestedSerial}
              </span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              This upload publishes once and mirrors automatically to:{' '}
              <span className="font-semibold text-white">
                {syncPreview.cohorts.map(formatCohortLabel).join(' · ')}
              </span>
            </p>
          </div>

          {/* Resource Category */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Resource Category (5-Section Master Blueprint)
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {categoryOptions.map((opt) => {
                const selected = category === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => handleCategoryChange(opt.value)}
                    className={`text-left px-3 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                      selected
                        ? 'bg-[#2563EB] border-[#2563EB] text-white'
                        : 'bg-[#111A2E] border-slate-700/80 text-slate-300 hover:border-sky-400/50'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Upload Mode Switch */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSourceMode('file')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                sourceMode === 'file'
                  ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                  : 'border-slate-700 text-slate-400 hover:text-white'
              }`}
            >
              <FileUp className="w-3.5 h-3.5" />
              Upload PDF File
            </button>
            <button
              type="button"
              onClick={() => setSourceMode('url')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                sourceMode === 'url'
                  ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                  : 'border-slate-700 text-slate-400 hover:text-white'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              Paste PDF URL
            </button>
          </div>

          {sourceMode === 'file' ? (
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-xl border-2 border-dashed border-slate-700 hover:border-sky-400 bg-[#090F1D] px-4 py-6 text-center transition cursor-pointer"
              >
                <FileUp className="w-7 h-7 text-sky-400 mx-auto mb-2" />
                {file ? (
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-white truncate">{file.name}</p>
                    <p className="text-xs text-emerald-400">
                      {(file.size / 1024).toFixed(0)} KB · Ready to publish
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1">
                    <p className="text-sm font-semibold text-slate-200">
                      Click to choose a PDF file
                    </p>
                    <p className="text-xs text-slate-400">
                      Supports notes, formula sheets, PYQs &amp; chapter DPPs
                    </p>
                  </div>
                )}
              </button>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Direct PDF URL
              </label>
              <input
                type="url"
                value={directUrl}
                onChange={(e) => setDirectUrl(e.target.value)}
                placeholder="https://... or /assets/aistudio/..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-700 bg-[#090F1D] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>
          )}

          {/* Title & Optional Description */}
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1">
              PDF Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={`e.g. ${cleanChapterName} — ${category}`}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-700 bg-[#090F1D] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Admin Unique Serial Number
              </label>
              <input
                type="text"
                value={serialCode}
                onChange={(e) => setSerialCode(e.target.value.toUpperCase())}
                placeholder={suggestedSerial}
                className="w-full px-3.5 py-2.5 rounded-xl border border-violet-500/40 bg-[#090F1D] font-mono text-xs font-bold text-violet-200 placeholder:text-slate-500 focus:outline-none focus:border-violet-400"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1">
                Short Description (Optional)
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="e.g. High-yield revision notes & solved examples"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-700 bg-[#090F1D] text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>

          {submitting && (
            <div className="space-y-1.5">
              <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#2563EB] to-sky-400 transition-all duration-200"
                  style={{ width: `${Math.max(12, uploadPct)}%` }}
                />
              </div>
              <p className="text-xs text-sky-300 inline-flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Uploading &amp; syncing to Dropper repository ({uploadPct}%)...
              </p>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-800">
            <ReusableButton type="button" variant="secondary" size="sm" onClick={onClose}>
              Cancel
            </ReusableButton>
            <ReusableButton type="submit" variant="primary" size="sm" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Publishing...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  Publish &amp; Auto-Sync PDF
                </>
              )}
            </ReusableButton>
          </div>
        </form>
      </div>
    </div>
  );
}
