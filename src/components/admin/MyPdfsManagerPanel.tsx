import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Hash,
  Loader2,
  Pencil,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { ReusableCard } from '../ReusableCard';
import {
  deleteMaterialDoc,
  purgeAllMaterialsFromFirebase,
} from '../../services/firestoreService';
import { saveUrlMaterialReliably } from '../../utils/serverPdfUpload';
import { matchesAdminSerialQuery } from '../../utils/pdfSerialNumber';
import { convertPdfMaterialToCbt, isConvertibleDppPdf } from '../../utils/pdfDppToCbt';
import type {
  ChapterRecord,
  MaterialResourceType,
  StudyMaterialRecord,
  SubjectRecord,
} from '../../types';

const PDF_CATEGORIES: Array<{
  sectionName: string;
  resourceType: MaterialResourceType;
}> = [
  { sectionName: 'Notes', resourceType: 'Notes' },
  { sectionName: 'Formula Sheets', resourceType: 'Formula Sheets' },
  { sectionName: 'Mind Maps', resourceType: 'Mindmaps' },
  { sectionName: 'PYQs / DPP', resourceType: 'Previous Year Questions (PYQs)' },
  { sectionName: 'DPPs', resourceType: 'DPPs' },
];

interface MyPdfsManagerPanelProps {
  materials: StudyMaterialRecord[];
  subjects: SubjectRecord[];
  chapters: ChapterRecord[];
  onEditFull?: (material: StudyMaterialRecord) => void;
  onFeedback?: (msg: { type: 'ok' | 'err'; text: string }) => void;
}

export function MyPdfsManagerPanel({
  materials,
  subjects,
  chapters,
  onEditFull,
  onFeedback,
}: MyPdfsManagerPanelProps) {
  const [query, setQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [convertStatus, setConvertStatus] = useState<string>('');
  const [copiedSerial, setCopiedSerial] = useState<string | null>(null);
  const [confirmPurgeAll, setConfirmPurgeAll] = useState(false);
  const [purgingAll, setPurgingAll] = useState(false);

  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSubjectId, setEditSubjectId] = useState('');
  const [editChapterId, setEditChapterId] = useState('');
  const [editSectionName, setEditSectionName] = useState('Notes');

  const subjectMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of subjects) map.set(s.id, s.name);
    return map;
  }, [subjects]);

  const chapterMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of chapters) map.set(c.id, c.name);
    return map;
  }, [chapters]);

  const pdfMaterials = useMemo(() => {
    return materials
      .filter((m) => (m.mediaType ?? 'pdf') === 'pdf' || /\.pdf(\?|$)/i.test(m.fileUrl || ''))
      .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
  }, [materials]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return pdfMaterials.filter((m) => {
      if (subjectFilter !== 'all' && m.subjectId !== subjectFilter) return false;
      const cat = (m.sectionName || m.resourceType || '').toLowerCase();
      if (categoryFilter !== 'all' && !cat.includes(categoryFilter.toLowerCase())) return false;
      if (!q) return true;
      if (matchesAdminSerialQuery(m, q)) return true;
      const subName = (subjectMap.get(m.subjectId) || '').toLowerCase();
      const chName = (chapterMap.get(m.chapterId) || '').toLowerCase();
      return (
        m.title.toLowerCase().includes(q) ||
        (m.fileName || '').toLowerCase().includes(q) ||
        subName.includes(q) ||
        chName.includes(q) ||
        cat.includes(q)
      );
    });
  }, [pdfMaterials, query, subjectFilter, categoryFilter, subjectMap, chapterMap]);

  const handleCopySerial = (serialCode: string) => {
    navigator.clipboard?.writeText(serialCode).catch(() => {});
    setCopiedSerial(serialCode);
    window.setTimeout(() => setCopiedSerial((prev) => (prev === serialCode ? null : prev)), 2000);
  };

  const handlePurgeAllPdfs = async () => {
    setPurgingAll(true);
    try {
      const res = await purgeAllMaterialsFromFirebase(materials);
      setConfirmPurgeAll(false);
      onFeedback?.({
        type: 'ok',
        text: `Cleared all previous PDF data (${res.deletedCount} record(s) removed across Server, RTDB & Firestore). Clean slate ready!`,
      });
    } catch (err) {
      onFeedback?.({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to clear previous PDFs.',
      });
    } finally {
      setPurgingAll(false);
    }
  };

  const handleConvertDppToCbt = async (material: StudyMaterialRecord) => {
    setConvertingId(material.id);
    setConvertStatus('Preparing PDF...');
    try {
      const subName = subjectMap.get(material.subjectId) || 'Physics';
      const chName = chapterMap.get(material.chapterId) || material.title;
      const result = await convertPdfMaterialToCbt({
        material,
        subjectName: subName,
        chapterName: chName,
        onProgress: setConvertStatus,
      });
      onFeedback?.({
        type: 'ok',
        text: `Converted "${result.testRecord.title}" into live CBT (${result.questionCount} Qs) with the exact same classes & chapter!`,
      });
    } catch (err) {
      onFeedback?.({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not convert DPP PDF into CBT.',
      });
    } finally {
      setConvertingId(null);
      setConvertStatus('');
    }
  };

  const handleQuickCategoryChange = async (
    material: StudyMaterialRecord,
    nextSectionName: string
  ) => {
    const matched =
      PDF_CATEGORIES.find((c) => c.sectionName === nextSectionName) ?? PDF_CATEGORIES[0];
    setBusyId(material.id);
    try {
      const { createdAt: _c, updatedAt: _u, createdAtIso: _ci, ...rest } = material;
      await saveUrlMaterialReliably({
        material: {
          ...rest,
          sectionName: matched.sectionName,
          resourceType: matched.resourceType,
        },
        isEdit: true,
      });
      onFeedback?.({
        type: 'ok',
        text: `Updated "${material.title}" category to ${matched.sectionName} — synced live to all devices.`,
      });
    } catch (err) {
      onFeedback?.({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update PDF category.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const startInlineEdit = (m: StudyMaterialRecord) => {
    setInlineEditId(m.id);
    setEditTitle(m.title);
    setEditSubjectId(m.subjectId);
    setEditChapterId(m.chapterId);
    setEditSectionName(m.sectionName || 'Notes');
  };

  const saveInlineEdit = async (material: StudyMaterialRecord) => {
    if (!editTitle.trim()) return;
    const matched =
      PDF_CATEGORIES.find((c) => c.sectionName === editSectionName) ?? PDF_CATEGORIES[0];
    setBusyId(material.id);
    try {
      const { createdAt: _c, updatedAt: _u, createdAtIso: _ci, ...rest } = material;
      await saveUrlMaterialReliably({
        material: {
          ...rest,
          title: editTitle.trim(),
          subjectId: editSubjectId || material.subjectId,
          chapterId: editChapterId || material.chapterId,
          sectionName: matched.sectionName,
          resourceType: matched.resourceType,
        },
        isEdit: true,
      });
      setInlineEditId(null);
      onFeedback?.({
        type: 'ok',
        text: `Saved changes to "${editTitle.trim()}" — live across all mobile & desktop devices.`,
      });
    } catch (err) {
      onFeedback?.({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not save PDF changes.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (material: StudyMaterialRecord) => {
    setBusyId(material.id);
    try {
      await deleteMaterialDoc(material);
      onFeedback?.({
        type: 'ok',
        text: `Deleted "${material.title}" from Firebase Cloud Storage, RTDB & Firestore.`,
      });
    } catch (err) {
      onFeedback?.({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not delete PDF.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const editAvailableChapters = useMemo(
    () => chapters.filter((c) => !editSubjectId || c.subjectId === editSubjectId),
    [chapters, editSubjectId]
  );

  return (
    <ReusableCard className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold preps-text-primary flex items-center gap-2">
            <FileText className="w-5 h-5 preps-text-accent" />
            My PDFs Library ({pdfMaterials.length})
          </h2>
          <p className="text-xs preps-text-secondary">
            Admin-only PDF index with unique Serial Numbers (PSKM-...). Search by serial number, edit category/chapter, convert DPP PDFs to CBT in 1 click, or wipe old PDFs.
          </p>
        </div>

        {/* Admin-Only Clear All Previous PDFs Control (Inline Confirmation) */}
        <div className="shrink-0">
          {!confirmPurgeAll ? (
            <button
              type="button"
              data-testid="admin-clear-all-pdfs-btn"
              onClick={() => setConfirmPurgeAll(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-rose-500/40 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear All Previous PDFs
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-xl border border-rose-500/50 bg-rose-950/50 text-xs">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              <span className="font-semibold text-rose-200">Delete ALL PDFs from Firebase?</span>
              <button
                type="button"
                disabled={purgingAll}
                onClick={() => void handlePurgeAllPdfs()}
                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {purgingAll ? 'Clearing...' : 'Yes, Wipe All'}
              </button>
              <button
                type="button"
                disabled={purgingAll}
                onClick={() => setConfirmPurgeAll(false)}
                className="px-2.5 py-1 rounded-lg border border-slate-600 text-slate-300 font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Filter Bar (Supports Admin Serial Number Search) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 preps-text-secondary pointer-events-none" />
          <input
            type="text"
            data-testid="my-pdfs-serial-search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Serial No. (PSKM-...), title, chapter..."
            aria-label="Search My PDFs by Serial Number or Title"
            className="w-full pl-9 pr-3 py-2 rounded-xl border text-xs bg-transparent preps-text-primary"
            style={{ borderColor: 'var(--border-strong)' }}
          />
        </div>
        <select
          aria-label="Filter PDFs by Subject"
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border text-xs bg-slate-900 text-slate-100"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          <option value="all">All Subjects ({subjects.length})</option>
          {subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter PDFs by Category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border text-xs bg-slate-900 text-slate-100"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          <option value="all">All Categories</option>
          {PDF_CATEGORIES.map((cat) => (
            <option key={cat.sectionName} value={cat.sectionName}>
              {cat.sectionName}
            </option>
          ))}
        </select>
      </div>

      {/* Live PDF List */}
      {filtered.length === 0 ? (
        <div
          className="p-8 rounded-2xl border border-dashed text-center space-y-1"
          style={{ borderColor: 'var(--border-strong)' }}
        >
          <p className="text-sm font-semibold preps-text-primary">
            {pdfMaterials.length === 0
              ? 'Clean Slate — 0 PDFs Currently Published'
              : 'No PDFs match your serial number or filter.'}
          </p>
          <p className="text-xs preps-text-secondary">
            Upload fresh PDFs via Bulk AI Uploader, Single Upload, or directly inside any chapter in Study Materials.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200/20 max-h-[600px] overflow-y-auto pr-1">
          {filtered.map((m) => {
            const isEditing = inlineEditId === m.id;
            const isBusy = busyId === m.id;
            const isConverting = convertingId === m.id;
            const subName = subjectMap.get(m.subjectId) || m.subjectId;
            const chName = chapterMap.get(m.chapterId) || m.chapterId;
            const canConvert = isConvertibleDppPdf(m);

            if (isEditing) {
              return (
                <div key={m.id} className="py-3 space-y-2.5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      placeholder="PDF Title"
                      className="px-3 py-1.5 rounded-lg border text-xs bg-slate-900 text-white border-slate-700"
                    />
                    <select
                      aria-label="Edit PDF Category"
                      value={editSectionName}
                      onChange={(e) => setEditSectionName(e.target.value)}
                      className="px-3 py-1.5 rounded-lg border text-xs bg-slate-900 text-white border-slate-700"
                    >
                      {PDF_CATEGORIES.map((cat) => (
                        <option key={cat.sectionName} value={cat.sectionName}>
                          {cat.sectionName}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Edit PDF Subject"
                      value={editSubjectId}
                      onChange={(e) => {
                        setEditSubjectId(e.target.value);
                        const firstCh = chapters.find((c) => c.subjectId === e.target.value);
                        if (firstCh) setEditChapterId(firstCh.id);
                      }}
                      className="px-3 py-1.5 rounded-lg border text-xs bg-slate-900 text-white border-slate-700"
                    >
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Edit PDF Chapter"
                      value={editChapterId}
                      onChange={(e) => setEditChapterId(e.target.value)}
                      className="px-3 py-1.5 rounded-lg border text-xs bg-slate-900 text-white border-slate-700"
                    >
                      {editAvailableChapters.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void saveInlineEdit(m)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      {isBusy ? 'Saving...' : 'Save'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setInlineEditId(null)}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-slate-600 text-xs font-semibold preps-text-secondary cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Cancel
                    </button>
                    {onEditFull && (
                      <button
                        type="button"
                        onClick={() => {
                          setInlineEditId(null);
                          onEditFull(m);
                        }}
                        className="ml-auto text-xs font-semibold preps-text-accent hover:underline cursor-pointer"
                      >
                        Advanced Edit →
                      </button>
                    )}
                  </div>
                </div>
              );
            }

            return (
              <div
                key={m.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {m.serialCode && (
                      <button
                        type="button"
                        onClick={() => handleCopySerial(m.serialCode!)}
                        title="Click to copy Admin Serial Number"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-violet-500/15 border border-violet-400/35 text-violet-300 font-mono text-[11px] font-bold hover:bg-violet-500/25 cursor-pointer"
                      >
                        <Hash className="w-3 h-3" />
                        {m.serialCode}
                        {copiedSerial === m.serialCode ? (
                          <Check className="w-3 h-3 text-emerald-400" />
                        ) : (
                          <Copy className="w-3 h-3 opacity-70" />
                        )}
                      </button>
                    )}
                    <p className="text-sm font-bold preps-text-primary truncate">{m.title}</p>
                  </div>
                  <p className="text-xs preps-text-secondary truncate">
                    {subName} · {chName}
                    {m.fileSizeBytes
                      ? ` · ${(m.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB`
                      : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {canConvert && (
                    <button
                      type="button"
                      disabled={Boolean(convertingId)}
                      onClick={() => void handleConvertDppToCbt(m)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                    >
                      {isConverting ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <Sparkles className="w-3 h-3" />
                      )}
                      {isConverting ? convertStatus || 'Converting...' : 'Convert to CBT'}
                    </button>
                  )}

                  {/* 1-Click Instant Category Switcher */}
                  <select
                    aria-label={`Change category for ${m.title}`}
                    disabled={isBusy}
                    value={
                      PDF_CATEGORIES.find(
                        (c) =>
                          c.sectionName.toLowerCase() === (m.sectionName || '').toLowerCase() ||
                          c.resourceType === m.resourceType
                      )?.sectionName ?? 'Notes'
                    }
                    onChange={(e) => void handleQuickCategoryChange(m, e.target.value)}
                    className="px-2 py-1 rounded-lg border text-[11px] font-semibold bg-slate-900 text-sky-300 border-slate-700 cursor-pointer disabled:opacity-50"
                  >
                    {PDF_CATEGORIES.map((cat) => (
                      <option key={cat.sectionName} value={cat.sectionName}>
                        {cat.sectionName}
                      </option>
                    ))}
                  </select>

                  {m.fileUrl && (
                    <a
                      href={m.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open PDF"
                      aria-label={`Open ${m.title}`}
                      className="p-1.5 rounded-lg border border-slate-700/60 text-sky-400 hover:bg-sky-500/10"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => startInlineEdit(m)}
                    title="Edit PDF Title, Subject, Chapter or Category"
                    aria-label={`Edit ${m.title}`}
                    className="p-1.5 rounded-lg border border-slate-700/60 preps-text-primary hover:bg-white/10 cursor-pointer disabled:opacity-50"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleDelete(m)}
                    title="Delete PDF"
                    aria-label={`Delete ${m.title}`}
                    className="p-1.5 rounded-lg border border-rose-500/30 text-rose-400 hover:bg-rose-500/10 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </ReusableCard>
  );
}
