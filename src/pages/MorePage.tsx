import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bot,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FileUp,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Link2,
  Loader2,
  Pencil,
  Redo2,
  Search,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { PageLayout } from '../layouts/PageLayout';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { SeoHead } from '../components/SeoHead';
import { AdminAiBuddyPanel } from '../components/admin/AdminAiBuddyPanel';
import { useMoreVault } from '../context/MoreVaultContext';
import {
  canMoveNode,
  getBreadcrumbTrail,
  getChildNodes,
  getFolderStats,
  getNodePathLabel,
  searchVaultNodes,
  type MoreVaultNode,
} from '../utils/moreVaultTree';
import { playClick, playSuccess } from '../utils/soundEffects';

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function MorePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    nodes,
    loading,
    isAuthorizedAdmin,
    historyState,
    canUndo,
    canRedo,
    busy,
    createFolder,
    uploadPdfsToFolder,
    addPdfLinkToFolder,
    renameNode,
    moveNode,
    deleteNode,
    undoLastTask,
    redoLastTask,
  } = useMoreVault();

  const rawFolderParam = searchParams.get('folder');
  const activeFolder = useMemo(() => {
    if (!rawFolderParam) return null;
    const found = nodes.find((n) => n.id === rawFolderParam && n.kind === 'folder');
    return found ?? null;
  }, [nodes, rawFolderParam]);
  const activeFolderId = activeFolder?.id ?? null;

  const [searchQuery, setSearchQuery] = useState('');
  const [showBuddyPanel, setShowBuddyPanel] = useState(false);
  const [showNewFolderForm, setShowNewFolderForm] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderDesc, setNewFolderDesc] = useState('');

  const [showUploadPanel, setShowUploadPanel] = useState(false);
  const [uploadMode, setUploadMode] = useState<'file' | 'url'>('file');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [pdfCustomTitle, setPdfCustomTitle] = useState('');
  const [pdfDescription, setPdfDescription] = useState('');
  const [pdfExternalUrl, setPdfExternalUrl] = useState('');
  const [uploadProgress, setUploadProgress] = useState<{ percent: number; fileName: string } | null>(
    null
  );

  const [renamingNode, setRenamingNode] = useState<MoreVaultNode | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [movingNode, setMovingNode] = useState<MoreVaultNode | null>(null);
  const [moveTargetId, setMoveTargetId] = useState<string>('');
  const [previewPdf, setPreviewPdf] = useState<MoreVaultNode | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const openFolder = (folderId: string | null) => {
    playClick();
    setSearchQuery('');
    if (!folderId) {
      setSearchParams({});
    } else {
      setSearchParams({ folder: folderId });
    }
  };

  const breadcrumbs = useMemo(
    () => getBreadcrumbTrail(nodes, activeFolderId),
    [nodes, activeFolderId]
  );

  const visibleItems = useMemo(() => {
    if (searchQuery.trim()) {
      return searchVaultNodes(nodes, searchQuery);
    }
    return getChildNodes(nodes, activeFolderId);
  }, [nodes, activeFolderId, searchQuery]);

  const visibleFolders = useMemo(
    () => visibleItems.filter((n) => n.kind === 'folder'),
    [visibleItems]
  );
  const visibleFiles = useMemo(
    () => visibleItems.filter((n) => n.kind === 'file'),
    [visibleItems]
  );

  const allFolders = useMemo(
    () => nodes.filter((n) => n.kind === 'folder'),
    [nodes]
  );

  const handleCreateFolder = async (e: FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    setFeedback(null);
    try {
      const res = await createFolder({
        name: newFolderName,
        parentId: activeFolderId,
        description: newFolderDesc,
      });
      if (res.ok) {
        playSuccess();
        setFeedback({ type: 'ok', text: res.message });
        setNewFolderName('');
        setNewFolderDesc('');
        setShowNewFolderForm(false);
      } else {
        setFeedback({ type: 'err', text: res.message });
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to create folder.',
      });
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files ?? []).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    setSelectedFiles(picked);
    if (picked.length === 1 && !pdfCustomTitle.trim()) {
      setPdfCustomTitle(
        picked[0].name
          .replace(/\.pdf$/i, '')
          .replace(/[_-]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      );
    }
  };

  const handleUploadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    try {
      if (uploadMode === 'url') {
        const res = await addPdfLinkToFolder({
          title: pdfCustomTitle,
          fileUrl: pdfExternalUrl,
          parentId: activeFolderId,
          description: pdfDescription,
        });
        if (res.ok) {
          playSuccess();
          setFeedback({ type: 'ok', text: res.message });
          setPdfCustomTitle('');
          setPdfExternalUrl('');
          setPdfDescription('');
          setShowUploadPanel(false);
        } else {
          setFeedback({ type: 'err', text: res.message });
        }
        return;
      }

      if (selectedFiles.length === 0) {
        setFeedback({ type: 'err', text: 'Please pick at least one PDF file to upload.' });
        return;
      }

      const res = await uploadPdfsToFolder({
        files: selectedFiles,
        parentId: activeFolderId,
        customTitle: pdfCustomTitle,
        description: pdfDescription,
        onProgress: (percent, fileName) => setUploadProgress({ percent, fileName }),
      });

      setUploadProgress(null);
      if (res.ok) {
        playSuccess();
        setFeedback({ type: 'ok', text: res.message });
        setSelectedFiles([]);
        setPdfCustomTitle('');
        setPdfDescription('');
        if (fileInputRef.current) fileInputRef.current.value = '';
        setShowUploadPanel(false);
      } else {
        setFeedback({ type: 'err', text: res.message });
      }
    } catch (err) {
      setUploadProgress(null);
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'PDF upload failed.',
      });
    }
  };

  const handleRenameSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!renamingNode || !renameDraft.trim()) return;
    setFeedback(null);
    const res = await renameNode(renamingNode.id, renameDraft);
    if (res.ok) {
      playSuccess();
      setFeedback({ type: 'ok', text: res.message });
      setRenamingNode(null);
      setRenameDraft('');
    } else {
      setFeedback({ type: 'err', text: res.message });
    }
  };

  const handleMoveSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!movingNode) return;
    setFeedback(null);
    const targetParent = moveTargetId === '__root__' || !moveTargetId ? null : moveTargetId;
    const res = await moveNode(movingNode.id, targetParent);
    if (res.ok) {
      playSuccess();
      setFeedback({ type: 'ok', text: res.message });
      setMovingNode(null);
    } else {
      setFeedback({ type: 'err', text: res.message });
    }
  };

  const handleDeleteNode = async (node: MoreVaultNode) => {
    playClick();
    setFeedback(null);
    const res = await deleteNode(node.id);
    if (res.ok) {
      playSuccess();
      setFeedback({
        type: 'ok',
        text: `${res.message} (Click Undo anytime to restore it.)`,
      });
      if (activeFolderId === node.id) {
        openFolder(node.parentId);
      }
    } else {
      setFeedback({ type: 'err', text: res.message });
    }
  };

  const currentFolderName = activeFolder ? activeFolder.name : 'More';
  const currentStats = getFolderStats(nodes, activeFolderId);

  return (
    <PageLayout>
      <SeoHead
        title={`${currentFolderName} — Study Vault & Guess Papers | PREPSKM.IN`}
        description="Explore nested folders, curated Guess Papers, expected exam PDFs, and supplementary study files on PREPSKM.IN."
        canonicalPath={activeFolderId ? `/more?folder=${activeFolderId}` : '/more'}
      />

      <ResponsiveContainer className="py-6 sm:py-8 space-y-6">
        {/* Top Hero Header */}
        <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div className="space-y-1.5">
            <p className="text-xs font-mono font-bold uppercase tracking-[0.14em] preps-text-accent">
              Nested File &amp; Folder Vault
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold preps-text-primary tracking-tight">
              {activeFolder ? activeFolder.name : 'More — Guess Papers & Nested Files'}
            </h1>
            <p className="text-sm preps-text-secondary max-w-2xl">
              {activeFolder?.description ||
                'Open Guess Paper or any nested folder to read and download curated exam PDFs. Organized cleanly across subfolders.'}
            </p>
          </div>

          {/* Search Input */}
          <div className="relative w-full lg:w-80 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              data-testid="more-vault-search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search folders or PDFs..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm preps-text-primary placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
            />
          </div>
        </header>

        {/* Breadcrumb Navigation + Admin Action Toolbar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <nav
            aria-label="Folder breadcrumbs"
            data-testid="more-vault-breadcrumbs"
            className="flex flex-wrap items-center gap-1.5 text-sm"
          >
            {activeFolder && (
              <button
                type="button"
                onClick={() => openFolder(activeFolder.parentId)}
                className="inline-flex items-center gap-1 mr-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold preps-text-secondary hover:preps-text-primary transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => openFolder(null)}
              className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                !activeFolderId
                  ? 'preps-text-primary bg-slate-100 dark:bg-slate-800'
                  : 'preps-text-secondary hover:preps-text-primary'
              }`}
            >
              More
            </button>

            {breadcrumbs.map((crumb, idx) => {
              const isLast = idx === breadcrumbs.length - 1;
              return (
                <div key={crumb.id} className="inline-flex items-center gap-1.5">
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                  <button
                    type="button"
                    onClick={() => openFolder(crumb.id)}
                    className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                      isLast
                        ? 'preps-text-primary bg-slate-100 dark:bg-slate-800'
                        : 'preps-text-secondary hover:preps-text-primary'
                    }`}
                  >
                    {crumb.name}
                  </button>
                </div>
              );
            })}

            <span className="ml-2 text-xs font-mono preps-text-secondary">
              ({currentStats.directFolders} folder{currentStats.directFolders === 1 ? '' : 's'} ·{' '}
              {currentStats.directFiles} PDF{currentStats.directFiles === 1 ? '' : 's'})
            </span>
          </nav>

          {/* Authorized Admin Controls */}
          {isAuthorizedAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="more-new-folder-btn"
                onClick={() => {
                  playClick();
                  setShowNewFolderForm((v) => !v);
                  setShowUploadPanel(false);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 preps-text-primary hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <FolderPlus className="w-3.5 h-3.5 preps-text-accent" />
                <span>New Folder</span>
              </button>

              <button
                type="button"
                data-testid="more-upload-pdf-btn"
                onClick={() => {
                  playClick();
                  setShowUploadPanel((v) => !v);
                  setShowNewFolderForm(false);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold text-white bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors whitespace-nowrap"
              >
                <FileUp className="w-3.5 h-3.5" />
                <span>Upload PDF Here</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  playClick();
                  setShowBuddyPanel((v) => !v);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                  showBuddyPanel
                    ? 'border-[var(--accent-primary)] bg-sky-50 dark:bg-sky-950/50 preps-text-accent'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 preps-text-primary hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Bot className="w-3.5 h-3.5" />
                <span>Admin AI Buddy</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  const res = await undoLastTask();
                  setFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
                }}
                disabled={!canUndo || busy}
                title="Undo last folder/PDF task"
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 preps-text-primary hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>{historyState.undoStack.length > 0 ? historyState.undoStack.length : ''}</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  const res = await redoLastTask();
                  setFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
                }}
                disabled={!canRedo || busy}
                title="Redo undone task"
                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 preps-text-primary hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Redo2 className="w-3.5 h-3.5" />
                <span>{historyState.redoStack.length > 0 ? historyState.redoStack.length : ''}</span>
              </button>
            </div>
          )}
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs sm:text-sm ${
              feedback.type === 'ok'
                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                : 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200'
            }`}
          >
            <span>{feedback.text}</span>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              aria-label="Dismiss message"
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Collapsible Admin AI Buddy Console right inside /more */}
        {isAuthorizedAdmin && showBuddyPanel && (
          <AdminAiBuddyPanel currentFolderId={activeFolderId} compact />
        )}

        {/* Inline New Folder Form (Admin) */}
        {isAuthorizedAdmin && showNewFolderForm && (
          <form
            onSubmit={handleCreateFolder}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 sm:p-5 space-y-3 shadow-sm"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold preps-text-primary">
                Create Nested Folder inside <span className="preps-text-accent">{currentFolderName}</span>
              </h2>
              <button
                type="button"
                onClick={() => setShowNewFolderForm(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Folder name (e.g. Physics 2027, Class 12 Set A)"
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
              />
              <input
                type="text"
                value={newFolderDesc}
                onChange={(e) => setNewFolderDesc(e.target.value)}
                placeholder="Optional short description"
                className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewFolderForm(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 preps-text-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newFolderName.trim() || busy}
                className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-50"
              >
                Create Folder
              </button>
            </div>
          </form>
        )}

        {/* Inline Upload PDF Panel (Admin) */}
        {isAuthorizedAdmin && showUploadPanel && (
          <form
            onSubmit={handleUploadSubmit}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 sm:p-5 space-y-4 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold preps-text-primary">
                Add PDF into <span className="preps-text-accent">{getNodePathLabel(nodes, activeFolderId)}</span>
              </h2>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setUploadMode('file')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    uploadMode === 'file'
                      ? 'border-slate-900 dark:border-sky-500 bg-slate-900 dark:bg-sky-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 preps-text-secondary'
                  }`}
                >
                  <FileUp className="w-3.5 h-3.5 inline mr-1" />
                  Upload PDF File(s)
                </button>
                <button
                  type="button"
                  onClick={() => setUploadMode('url')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    uploadMode === 'url'
                      ? 'border-slate-900 dark:border-sky-500 bg-slate-900 dark:bg-sky-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 preps-text-secondary'
                  }`}
                >
                  <Link2 className="w-3.5 h-3.5 inline mr-1" />
                  Paste PDF Link
                </button>
              </div>
            </div>

            {uploadMode === 'file' ? (
              <div className="space-y-3">
                <label className="block rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 p-5 text-center cursor-pointer hover:border-[var(--accent-primary)] transition-colors">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    multiple
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                  <FileUp className="w-6 h-6 mx-auto mb-2 preps-text-accent" />
                  <p className="text-sm font-semibold preps-text-primary">
                    {selectedFiles.length > 0
                      ? `${selectedFiles.length} PDF file${selectedFiles.length === 1 ? '' : 's'} ready: ${selectedFiles.map((f) => f.name).join(', ')}`
                      : 'Click to choose one or multiple PDF files (up to 50 MB each)'}
                  </p>
                  <p className="text-xs preps-text-secondary mt-1">
                    Uploads directly to Firebase Storage and publishes instantly for all students.
                  </p>
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={pdfCustomTitle}
                    onChange={(e) => setPdfCustomTitle(e.target.value)}
                    placeholder={
                      selectedFiles.length > 1
                        ? 'Multi-PDF upload uses clean filenames automatically'
                        : 'PDF Display Title (optional)'
                    }
                    disabled={selectedFiles.length > 1}
                    className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary disabled:opacity-50"
                  />
                  <input
                    type="text"
                    value={pdfDescription}
                    onChange={(e) => setPdfDescription(e.target.value)}
                    placeholder="Short note (e.g. Expected 2027 Paper with Solutions)"
                    className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary"
                  />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={pdfCustomTitle}
                  onChange={(e) => setPdfCustomTitle(e.target.value)}
                  placeholder="PDF Title"
                  className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary"
                />
                <input
                  type="url"
                  required
                  value={pdfExternalUrl}
                  onChange={(e) => setPdfExternalUrl(e.target.value)}
                  placeholder="https://... (direct PDF URL)"
                  className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary"
                />
                <input
                  type="text"
                  value={pdfDescription}
                  onChange={(e) => setPdfDescription(e.target.value)}
                  placeholder="Short note (optional)"
                  className="px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary"
                />
              </div>
            )}

            {uploadProgress && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs preps-text-secondary">
                  <span className="truncate">Uploading {uploadProgress.fileName}...</span>
                  <span className="font-mono font-bold">{uploadProgress.percent}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-sky-500 transition-all duration-200"
                    style={{ width: `${uploadProgress.percent}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowUploadPanel(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 preps-text-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 disabled:opacity-50"
              >
                {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileUp className="w-3.5 h-3.5" />}
                <span>{uploadMode === 'file' ? 'Upload & Publish PDF' : 'Save PDF Link'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Main Vault Explorer Content */}
        {loading && nodes.length === 0 ? (
          <div className="py-16 text-center text-sm preps-text-secondary">
            Loading nested folders &amp; PDFs...
          </div>
        ) : (
          <div className="space-y-8">
            {/* Nested Folders Grid */}
            {visibleFolders.length > 0 && (
              <section className="space-y-3" aria-label="Folders">
                <h2 className="text-xs font-mono font-bold uppercase tracking-[0.14em] preps-text-secondary">
                  {searchQuery.trim() ? `Matching Folders (${visibleFolders.length})` : `Folders (${visibleFolders.length})`}
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {visibleFolders.map((folder) => {
                    const stats = getFolderStats(nodes, folder.id);
                    return (
                      <article
                        key={folder.id}
                        data-testid={`vault-folder-card-${folder.id}`}
                        className="group rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/80 hover:border-slate-300 dark:hover:border-slate-600 transition-all shadow-sm flex flex-col justify-between"
                      >
                        <button
                          type="button"
                          onClick={() => openFolder(folder.id)}
                          className="w-full text-left p-4 sm:p-5 space-y-3 focus:outline-none"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 flex items-center justify-center shrink-0">
                              <Folder className="w-5 h-5 text-amber-600 dark:text-amber-400 group-hover:hidden" />
                              <FolderOpen className="w-5 h-5 text-amber-600 dark:text-amber-400 hidden group-hover:block" />
                            </div>
                            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform mt-1" />
                          </div>

                          <div className="space-y-1">
                            <h3 className="font-display text-base sm:text-lg font-extrabold preps-text-primary group-hover:preps-text-accent transition-colors">
                              {folder.name}
                            </h3>
                            {folder.description && (
                              <p className="text-xs preps-text-secondary line-clamp-2">
                                {folder.description}
                              </p>
                            )}
                            {searchQuery.trim() && (
                              <p className="text-[11px] font-mono preps-text-secondary">
                                {getNodePathLabel(nodes, folder.parentId)}
                              </p>
                            )}
                          </div>

                          <div className="pt-1 flex items-center gap-3 text-xs font-mono preps-text-secondary">
                            <span>
                              {stats.totalNestedFolders} subfolder{stats.totalNestedFolders === 1 ? '' : 's'}
                            </span>
                            <span>·</span>
                            <span>
                              {stats.totalNestedFiles} PDF{stats.totalNestedFiles === 1 ? '' : 's'}
                            </span>
                          </div>
                        </button>

                        {isAuthorizedAdmin && (
                          <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingNode(folder);
                                setRenameDraft(folder.name);
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold preps-text-secondary hover:preps-text-primary hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Rename</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMovingNode(folder);
                                setMoveTargetId(folder.parentId || '__root__');
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold preps-text-secondary hover:preps-text-primary hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <FolderInput className="w-3 h-3" />
                              <span>Move</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteNode(folder)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              </section>
            )}

            {/* PDF Files Grid */}
            {visibleFiles.length > 0 && (
              <section className="space-y-3" aria-label="PDF Files">
                <h2 className="text-xs font-mono font-bold uppercase tracking-[0.14em] preps-text-secondary">
                  {searchQuery.trim() ? `Matching PDFs (${visibleFiles.length})` : `PDF Files (${visibleFiles.length})`}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {visibleFiles.map((file) => (
                    <article
                      key={file.id}
                      data-testid={`vault-file-card-${file.id}`}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/80 p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-sm"
                    >
                      <div className="flex items-start gap-3.5">
                        <div className="w-10 h-10 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200/80 dark:border-rose-800/60 flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <h3 className="font-display text-base font-bold preps-text-primary break-words">
                            {file.name}
                          </h3>
                          {file.description && (
                            <p className="text-xs preps-text-secondary">{file.description}</p>
                          )}
                          <p className="text-[11px] font-mono preps-text-secondary">
                            {file.fileName || 'Document.pdf'}
                            {file.fileSizeBytes ? ` · ${formatBytes(file.fileSizeBytes)}` : ''}
                            {searchQuery.trim() ? ` · ${getNodePathLabel(nodes, file.parentId)}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                        <div className="flex items-center gap-2">
                          {file.fileUrl && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  playClick();
                                  setPreviewPdf(file);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Read PDF</span>
                              </button>
                              <a
                                href={file.fileUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                download={file.fileName || `${file.name}.pdf`}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 preps-text-primary hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>Download</span>
                              </a>
                            </>
                          )}
                        </div>

                        {isAuthorizedAdmin && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingNode(file);
                                setRenameDraft(file.name);
                              }}
                              aria-label={`Rename ${file.name}`}
                              className="p-1.5 rounded-md preps-text-secondary hover:preps-text-primary hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setMovingNode(file);
                                setMoveTargetId(file.parentId || '__root__');
                              }}
                              aria-label={`Move ${file.name}`}
                              className="p-1.5 rounded-md preps-text-secondary hover:preps-text-primary hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <FolderInput className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteNode(file)}
                              aria-label={`Delete ${file.name}`}
                              className="p-1.5 rounded-md text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {/* Empty Folder State */}
            {visibleFolders.length === 0 && visibleFiles.length === 0 && (
              <div
                data-testid="more-vault-empty-state"
                className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-slate-950/40 px-6 py-12 text-center space-y-3"
              >
                <FolderOpen className="w-9 h-9 mx-auto text-slate-400" />
                <div className="space-y-1">
                  <h3 className="font-display text-base font-bold preps-text-primary">
                    {searchQuery.trim()
                      ? `No folders or PDFs matched "${searchQuery}"`
                      : `${currentFolderName} has no PDFs or subfolders yet`}
                  </h3>
                  <p className="text-xs sm:text-sm preps-text-secondary max-w-md mx-auto">
                    {isAuthorizedAdmin
                      ? `Upload PDFs directly into ${currentFolderName}, create a nested subfolder, or ask Admin AI Buddy to build your folder hierarchy automatically.`
                      : 'Check back soon — new Guess Papers and curated exam PDFs are added here regularly.'}
                  </p>
                </div>

                {isAuthorizedAdmin && !searchQuery.trim() && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowUploadPanel(true);
                        setShowNewFolderForm(false);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500"
                    >
                      <FileUp className="w-3.5 h-3.5" />
                      <span>Upload PDF into {currentFolderName}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowNewFolderForm(true);
                        setShowUploadPanel(false);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 preps-text-primary"
                    >
                      <FolderPlus className="w-3.5 h-3.5" />
                      <span>Create Subfolder</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </ResponsiveContainer>

      {/* Rename Modal */}
      {renamingNode && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleRenameSubmit}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold preps-text-primary">
                Rename {renamingNode.kind === 'folder' ? 'Folder' : 'PDF'}
              </h3>
              <button
                type="button"
                onClick={() => setRenamingNode(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              required
              autoFocus
              value={renameDraft}
              onChange={(e) => setRenameDraft(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenamingNode(null)}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 preps-text-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-slate-900 dark:bg-sky-600"
              >
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Move Modal */}
      {movingNode && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleMoveSubmit}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-5 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold preps-text-primary">
                Move &ldquo;{movingNode.name}&rdquo;
              </h3>
              <button
                type="button"
                onClick={() => setMovingNode(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <select
              value={moveTargetId}
              onChange={(e) => setMoveTargetId(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary"
            >
              <option value="__root__">More (Top Level)</option>
              {allFolders
                .filter((f) => canMoveNode(nodes, movingNode.id, f.id))
                .map((f) => (
                  <option key={f.id} value={f.id}>
                    {getNodePathLabel(nodes, f.id)}
                  </option>
                ))}
            </select>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMovingNode(null)}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 preps-text-secondary"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-slate-900 dark:bg-sky-600"
              >
                Move Here
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Inline PDF Reader Modal */}
      {previewPdf && previewPdf.fileUrl && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6">
          <div className="w-full max-w-5xl h-[88vh] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 flex flex-col overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <div className="min-w-0">
                <h3 className="font-display text-sm sm:text-base font-bold preps-text-primary truncate">
                  {previewPdf.name}
                </h3>
                <p className="text-[11px] font-mono preps-text-secondary truncate">
                  {getNodePathLabel(nodes, previewPdf.parentId)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewPdf.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 preps-text-primary hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Tab</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewPdf(null)}
                  aria-label="Close PDF preview"
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              title={previewPdf.name}
              src={previewPdf.fileUrl}
              className="w-full flex-1 bg-slate-100 dark:bg-slate-900"
            />
          </div>
        </div>
      )}
    </PageLayout>
  );
}
