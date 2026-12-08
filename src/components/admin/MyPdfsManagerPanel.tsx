import { useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  FileText,
  Pencil,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { ReusableCard } from '../ReusableCard';
import { deleteMaterialDoc } from '../../services/firestoreService';
import { saveUrlMaterialReliably } from '../../utils/serverPdfUpload';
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
  { sectionName: 'Short Notes', resourceType: 'Short Notes' },
  { sectionName: 'Formula Sheets', resourceType: 'Formula Sheets' },
  { sectionName: 'DPPs', resourceType: 'DPPs' },
  { sectionName: 'Previous Year Questions (PYQs)', resourceType: 'Previous Year Questions (PYQs)' },
  { sectionName: 'Important Questions', resourceType: 'Important Questions' },
  { sectionName: 'Mind Maps', resourceType: 'Custom Resources' },
  { sectionName: 'NCERT Notes', resourceType: 'Custom Resources' },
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
  const [inlineEditId, setInlineEditId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSubjectId, setEditSubjectId] = useState('');
  const [editChapterId, setEditChapterId] = useState('');
  const [editSectionName, setEditSectionName] = useState('Short Notes');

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
    setEditSectionName(m.sectionName || 'Short Notes');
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
            Every PDF uploaded from Single Upload, Bulk Upload, Chapter Modal, or PDF Cropper appears here — change category, edit chapter, or delete live across all mobiles.
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 preps-text-secondary pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search PDF title, chapter..."
            aria-label="Search My PDFs"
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
          <p className="text-sm font-semibold preps-text-primary">No PDFs match your filter yet.</p>
          <p className="text-xs preps-text-secondary">
            Upload any single PDF, bulk bundle, or cropped PDF and it will appear right here immediately.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200/20 max-h-[600px] overflow-y-auto pr-1">
          {filtered.map((m) => {
            const isEditing = inlineEditId === m.id;
            const isBusy = busyId === m.id;
            const subName = subjectMap.get(m.subjectId) || m.subjectId;
            const chName = chapterMap.get(m.chapterId) || m.chapterId;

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
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="text-sm font-bold preps-text-primary truncate">{m.title}</p>
                  <p className="text-xs preps-text-secondary truncate">
                    {subName} · {chName}
                    {m.fileSizeBytes
                      ? ` · ${(m.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB`
                      : ''}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {/* 1-Click Instant Category Switcher */}
                  <select
                    aria-label={`Change category for ${m.title}`}
                    disabled={isBusy}
                    value={
                      PDF_CATEGORIES.find(
                        (c) =>
                          c.sectionName.toLowerCase() === (m.sectionName || '').toLowerCase() ||
                          c.resourceType === m.resourceType
                      )?.sectionName ?? 'Short Notes'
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
