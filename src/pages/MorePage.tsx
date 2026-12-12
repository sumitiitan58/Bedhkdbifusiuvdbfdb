import { useMemo, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Bot,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileArchive,
  FileText,
  FileUp,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  Pencil,
  Play,
  Redo2,
  Rows3,
  Search,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { PageLayout } from '../layouts/PageLayout';
import { ResponsiveContainer } from '../components/ResponsiveContainer';
import { SeoHead } from '../components/SeoHead';
import { AdminAiBuddyPanel } from '../components/admin/AdminAiBuddyPanel';
import {
  MoreVaultAdminTools,
  type ActiveAdminToolPanel,
} from '../components/more/MoreVaultAdminTools';
import { useMoreVault } from '../context/MoreVaultContext';
import {
  canMoveNode,
  getBreadcrumbTrail,
  getFolderStats,
  getNodePathLabel,
  getRowsInFolder,
  groupNodesByRow,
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
  const [activeAdminPanel, setActiveAdminPanel] = useState<ActiveAdminToolPanel>(null);
  const [panelDefaultRowId, setPanelDefaultRowId] = useState<string | null>(null);

  const [renamingNode, setRenamingNode] = useState<MoreVaultNode | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [movingNode, setMovingNode] = useState<MoreVaultNode | null>(null);
  const [moveTargetId, setMoveTargetId] = useState<string>('__root__');
  const [moveTargetRowId, setMoveTargetRowId] = useState<string>('');
  const [previewPdf, setPreviewPdf] = useState<MoreVaultNode | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const openFolder = (folderId: string | null) => {
    playClick();
    setSearchQuery('');
    setActiveAdminPanel(null);
    setPanelDefaultRowId(null);
    if (!folderId) {
      setSearchParams({});
    } else {
      setSearchParams({ folder: folderId });
    }
  };

  const toggleAdminTool = (panel: ActiveAdminToolPanel, targetRowId: string | null = null) => {
    playClick();
    setPanelDefaultRowId(targetRowId);
    setActiveAdminPanel((current) =>
      current === panel && panelDefaultRowId === targetRowId ? null : panel
    );
  };

  const breadcrumbs = useMemo(
    () => getBreadcrumbTrail(nodes, activeFolderId),
    [nodes, activeFolderId]
  );

  const rowsInActiveFolder = useMemo(
    () => getRowsInFolder(nodes, activeFolderId),
    [nodes, activeFolderId]
  );

  const groupedContent = useMemo(
    () => groupNodesByRow(nodes, activeFolderId),
    [nodes, activeFolderId]
  );

  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return null;
    const hits = searchVaultNodes(nodes, searchQuery);
    return {
      folders: hits.filter((n) => n.kind === 'folder'),
      mocks: hits.filter((n) => n.kind === 'mock'),
      files: hits.filter((n) => n.kind === 'file'),
    };
  }, [nodes, searchQuery]);

  const allFolders = useMemo(
    () => nodes.filter((n) => n.kind === 'folder'),
    [nodes]
  );

  const moveDestinationRows = useMemo(() => {
    const destParent = moveTargetId === '__root__' || !moveTargetId ? null : moveTargetId;
    return getRowsInFolder(nodes, destParent);
  }, [nodes, moveTargetId]);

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
    const res = await moveNode(movingNode.id, targetParent, moveTargetRowId || null);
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

  const renderFolderCard = (folder: MoreVaultNode, showPathHint = false) => {
    const stats = getFolderStats(nodes, folder.id);
    const isMockFolder = folder.id === 'folder-mock-tests';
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
            <div
              className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${
                isMockFolder
                  ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200/80 dark:border-emerald-800/60'
                  : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200/80 dark:border-amber-800/60'
              }`}
            >
              {isMockFolder ? (
                <ClipboardCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <>
                  <Folder className="w-5 h-5 text-amber-600 dark:text-amber-400 group-hover:hidden" />
                  <FolderOpen className="w-5 h-5 text-amber-600 dark:text-amber-400 hidden group-hover:block" />
                </>
              )}
            </div>
            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform mt-1" />
          </div>

          <div className="space-y-1">
            <h3 className="font-display text-base sm:text-lg font-extrabold preps-text-primary group-hover:preps-text-accent transition-colors">
              {folder.name}
            </h3>
            {folder.description && (
              <p className="text-xs preps-text-secondary line-clamp-2">{folder.description}</p>
            )}
            {showPathHint && (
              <p className="text-[11px] font-mono preps-text-secondary">
                {getNodePathLabel(nodes, folder.parentId)}
              </p>
            )}
          </div>

          <div className="pt-1 flex flex-wrap items-center gap-2 text-xs font-mono tabular-nums preps-text-secondary">
            <span>
              {stats.totalNestedFolders} subfolder{stats.totalNestedFolders === 1 ? '' : 's'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {stats.totalNestedFiles} PDF{stats.totalNestedFiles === 1 ? '' : 's'}
            </span>
            {stats.totalNestedMocks > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {stats.totalNestedMocks} Mock{stats.totalNestedMocks === 1 ? '' : 's'}
                </span>
              </>
            )}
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
                setMoveTargetRowId(folder.rowId || '');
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
  };

  const renderMockCard = (mock: MoreVaultNode, showPathHint = false) => {
    const targetSlug = mock.mockSlug || mock.mockTestId || '';
    return (
      <article
        key={mock.id}
        data-testid={`vault-mock-card-${mock.id}`}
        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/80 p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-sm"
      >
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-center shrink-0">
            <ClipboardCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="font-display text-base font-bold preps-text-primary break-words">
              {mock.name}
            </h3>
            {mock.description && (
              <p className="text-xs preps-text-secondary line-clamp-2">{mock.description}</p>
            )}
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums preps-text-secondary">
              <span>{mock.mockExamLabel || 'NTA CBT Mock'}</span>
              {typeof mock.mockQuestionCount === 'number' && mock.mockQuestionCount > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{mock.mockQuestionCount} Qs</span>
                </>
              )}
              {typeof mock.mockDurationMinutes === 'number' && mock.mockDurationMinutes > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {mock.mockDurationMinutes} min
                  </span>
                </>
              )}
              {showPathHint && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{getNodePathLabel(nodes, mock.parentId)}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800/80">
          {targetSlug ? (
            <Link
              to={`/cbt-mocks/${encodeURIComponent(targetSlug)}`}
              onClick={() => playClick()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Start CBT Mock</span>
            </Link>
          ) : (
            <span className="text-xs preps-text-secondary">Mock unavailable</span>
          )}

          {isAuthorizedAdmin && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setRenamingNode(mock);
                  setRenameDraft(mock.name);
                }}
                aria-label={`Rename ${mock.name}`}
                className="p-1.5 rounded-md preps-text-secondary hover:preps-text-primary hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setMovingNode(mock);
                  setMoveTargetId(mock.parentId || '__root__');
                  setMoveTargetRowId(mock.rowId || '');
                }}
                aria-label={`Move ${mock.name}`}
                className="p-1.5 rounded-md preps-text-secondary hover:preps-text-primary hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <FolderInput className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleDeleteNode(mock)}
                aria-label={`Delete ${mock.name}`}
                className="p-1.5 rounded-md text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </article>
    );
  };

  const renderFileCard = (file: MoreVaultNode, showPathHint = false) => (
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
          {file.description && <p className="text-xs preps-text-secondary">{file.description}</p>}
          <p className="text-[11px] font-mono preps-text-secondary">
            {file.fileName || 'Document.pdf'}
            {file.fileSizeBytes ? ` · ${formatBytes(file.fileSizeBytes)}` : ''}
            {showPathHint ? ` · ${getNodePathLabel(nodes, file.parentId)}` : ''}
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
                setMoveTargetRowId(file.rowId || '');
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
  );

  const currentFolderName = activeFolder ? activeFolder.name : 'More';
  const currentStats = getFolderStats(nodes, activeFolderId);
  const isEmptyFolder =
    !searchResults &&
    groupedContent.rows.length === 0 &&
    groupedContent.ungroupedFolders.length === 0 &&
    groupedContent.ungroupedMocks.length === 0 &&
    groupedContent.ungroupedFiles.length === 0;

  return (
    <PageLayout>
      <SeoHead
        title={`${currentFolderName} — Study Vault, Guess Papers & Mock Tests | PREPSKM.IN`}
        description="Explore nested folders, horizontal study rows, Guess Papers, imported CBT Mock Tests, and curated exam PDFs on PREPSKM.IN."
        canonicalPath={activeFolderId ? `/more?folder=${activeFolderId}` : '/more'}
      />

      <ResponsiveContainer className="py-6 sm:py-8 space-y-6">
        {/* Top Hero Header */}
        <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div className="space-y-1.5">
            <p className="text-xs font-mono font-bold uppercase tracking-[0.14em] preps-text-accent">
              Nested File, Row &amp; Mock Test Vault
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold preps-text-primary tracking-tight">
              {activeFolder ? activeFolder.name : 'More — Guess Papers, Mock Tests & Nested Files'}
            </h1>
            <p className="text-sm preps-text-secondary max-w-2xl">
              {activeFolder?.description ||
                'Open Guess Paper, Mock Tests, or any nested folder and row to read PDFs and launch full NTA CBT mock tests.'}
            </p>
          </div>

          <div className="relative w-full lg:w-80 shrink-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              data-testid="more-vault-search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search folders, mocks or PDFs..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm preps-text-primary placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[var(--accent-primary)]"
            />
          </div>
        </header>

        {/* Breadcrumb Navigation + Admin Action Toolbar */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <nav
            aria-label="Folder breadcrumbs"
            data-testid="more-vault-breadcrumbs"
            className="flex flex-wrap items-center gap-1.5 text-sm"
          >
            {activeFolder && (
              <button
                type="button"
                onClick={() => openFolder(activeFolder.parentId)}
                className="inline-flex items-center gap-1 mr-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-semibold preps-text-secondary hover:preps-text-primary transition-colors whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => openFolder(null)}
              className={`px-2 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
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
                    className={`px-2 py-1 rounded-md font-semibold transition-colors whitespace-nowrap ${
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

            <span className="ml-2 text-xs font-mono tabular-nums preps-text-secondary">
              ({currentStats.directFolders} folder{currentStats.directFolders === 1 ? '' : 's'} ·{' '}
              {currentStats.directMocks} mock{currentStats.directMocks === 1 ? '' : 's'} ·{' '}
              {currentStats.directFiles} PDF{currentStats.directFiles === 1 ? '' : 's'}
              {currentStats.directRows > 0
                ? ` · ${currentStats.directRows} row${currentStats.directRows === 1 ? '' : 's'}`
                : ''}
              )
            </span>
          </nav>

          {/* Authorized Admin Controls */}
          {isAuthorizedAdmin && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="more-new-folder-btn"
                onClick={() => toggleAdminTool('new-folder', null)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 preps-text-primary hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <FolderPlus className="w-3.5 h-3.5 preps-text-accent" />
                <span>New Folder</span>
              </button>

              <button
                type="button"
                data-testid="more-new-row-btn"
                onClick={() => toggleAdminTool('new-row', null)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 preps-text-primary hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Rows3 className="w-3.5 h-3.5 preps-text-accent" />
                <span>New Row</span>
              </button>

              <button
                type="button"
                data-testid="more-upload-pdf-btn"
                onClick={() => toggleAdminTool('upload-pdf', null)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-white bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 transition-colors whitespace-nowrap"
              >
                <FileUp className="w-3.5 h-3.5" />
                <span>Upload PDF</span>
              </button>

              <button
                type="button"
                data-testid="more-import-mock-btn"
                onClick={() => toggleAdminTool('import-mock', null)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 transition-colors whitespace-nowrap"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>Import Mock Test</span>
              </button>

              <button
                type="button"
                data-testid="more-import-zip-btn"
                onClick={() => toggleAdminTool('import-zip', null)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 preps-text-primary hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <FileArchive className="w-3.5 h-3.5 preps-text-accent" />
                <span>Import ZIP (Folders)</span>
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
                <span>AI Buddy</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  const res = await undoLastTask();
                  setFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
                }}
                disabled={!canUndo || busy}
                title="Undo last task"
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

        {/* Modular Admin Tool Forms (New Folder / New Row / Upload PDF / Import Mock / Import Nested ZIP) */}
        {isAuthorizedAdmin && (
          <MoreVaultAdminTools
            activePanel={activeAdminPanel}
            activeFolderId={activeFolderId}
            availableRows={rowsInActiveFolder}
            defaultRowId={panelDefaultRowId}
            onClose={() => {
              setActiveAdminPanel(null);
              setPanelDefaultRowId(null);
            }}
            onFeedback={setFeedback}
          />
        )}

        {/* Main Vault Explorer Content */}
        {loading && nodes.length === 0 ? (
          <div className="py-16 text-center text-sm preps-text-secondary">
            Loading nested folders, rows &amp; mock tests...
          </div>
        ) : searchResults ? (
          <div className="space-y-8">
            {searchResults.folders.length > 0 && (
              <section className="space-y-3" aria-label="Matching Folders">
                <h2 className="text-xs font-mono font-bold uppercase tracking-[0.14em] preps-text-secondary">
                  Matching Folders ({searchResults.folders.length})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {searchResults.folders.map((folder) => renderFolderCard(folder, true))}
                </div>
              </section>
            )}

            {searchResults.mocks.length > 0 && (
              <section className="space-y-3" aria-label="Matching Mock Tests">
                <h2 className="text-xs font-mono font-bold uppercase tracking-[0.14em] preps-text-secondary">
                  Matching CBT Mock Tests ({searchResults.mocks.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {searchResults.mocks.map((mock) => renderMockCard(mock, true))}
                </div>
              </section>
            )}

            {searchResults.files.length > 0 && (
              <section className="space-y-3" aria-label="Matching PDFs">
                <h2 className="text-xs font-mono font-bold uppercase tracking-[0.14em] preps-text-secondary">
                  Matching PDFs ({searchResults.files.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {searchResults.files.map((file) => renderFileCard(file, true))}
                </div>
              </section>
            )}

            {searchResults.folders.length === 0 &&
              searchResults.mocks.length === 0 &&
              searchResults.files.length === 0 && (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 px-6 py-12 text-center space-y-2">
                  <p className="font-display text-base font-bold preps-text-primary">
                    No folders, mock tests, or PDFs matched &ldquo;{searchQuery}&rdquo;
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-xs font-semibold preps-text-accent hover:underline"
                  >
                    Clear search
                  </button>
                </div>
              )}
          </div>
        ) : (
          <div className="space-y-8">
            {/* Ungrouped Folders */}
            {groupedContent.ungroupedFolders.length > 0 && (
              <section className="space-y-3" aria-label="Folders">
                <h2 className="text-xs font-mono font-bold uppercase tracking-[0.14em] preps-text-secondary">
                  Folders ({groupedContent.ungroupedFolders.length})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {groupedContent.ungroupedFolders.map((folder) => renderFolderCard(folder))}
                </div>
              </section>
            )}

            {/* Ungrouped Mock Tests */}
            {groupedContent.ungroupedMocks.length > 0 && (
              <section className="space-y-3" aria-label="Mock Tests">
                <h2 className="text-xs font-mono font-bold uppercase tracking-[0.14em] preps-text-secondary">
                  CBT Mock Tests ({groupedContent.ungroupedMocks.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {groupedContent.ungroupedMocks.map((mock) => renderMockCard(mock))}
                </div>
              </section>
            )}

            {/* Ungrouped PDF Files */}
            {groupedContent.ungroupedFiles.length > 0 && (
              <section className="space-y-3" aria-label="PDF Files">
                <h2 className="text-xs font-mono font-bold uppercase tracking-[0.14em] preps-text-secondary">
                  PDF Files ({groupedContent.ungroupedFiles.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {groupedContent.ungroupedFiles.map((file) => renderFileCard(file))}
                </div>
              </section>
            )}

            {/* Custom Horizontal Row Sections */}
            {groupedContent.rows.map(({ row, folders, mocks, files }) => {
              const rowItemCount = folders.length + mocks.length + files.length;
              return (
                <section
                  key={row.id}
                  data-testid={`vault-row-section-${row.id}`}
                  aria-label={`Row ${row.name}`}
                  className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-4"
                >
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <h2 className="font-display text-lg sm:text-xl font-extrabold preps-text-primary">
                          {row.name}
                        </h2>
                        <span className="text-xs font-mono tabular-nums preps-text-secondary">
                          {rowItemCount} item{rowItemCount === 1 ? '' : 's'}
                        </span>
                      </div>
                      {row.description && (
                        <p className="text-xs sm:text-sm preps-text-secondary">{row.description}</p>
                      )}
                    </div>

                    {isAuthorizedAdmin && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleAdminTool('new-folder', row.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 preps-text-primary hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          <FolderPlus className="w-3 h-3 preps-text-accent" />
                          <span>+ Folder</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleAdminTool('upload-pdf', row.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 preps-text-primary hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          <FileUp className="w-3 h-3 preps-text-accent" />
                          <span>+ PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleAdminTool('import-mock', row.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 preps-text-primary hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          <ClipboardCheck className="w-3 h-3 text-emerald-500" />
                          <span>+ Mock</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleAdminTool('import-zip', row.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 preps-text-primary hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          <FileArchive className="w-3 h-3 preps-text-accent" />
                          <span>+ ZIP</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingNode(row);
                            setRenameDraft(row.name);
                          }}
                          aria-label={`Rename row ${row.name}`}
                          className="p-1.5 rounded-md preps-text-secondary hover:preps-text-primary hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteNode(row)}
                          aria-label={`Remove row ${row.name}`}
                          className="p-1.5 rounded-md text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {rowItemCount === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-5 py-6 text-xs preps-text-secondary">
                      This row is empty. Add a folder, upload PDFs, import a Mock Test, or import a multi-folder ZIP into <strong>{row.name}</strong>.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {folders.map((folder) => renderFolderCard(folder))}
                      {mocks.map((mock) => renderMockCard(mock))}
                      {files.map((file) => renderFileCard(file))}
                    </div>
                  )}
                </section>
              );
            })}

            {/* Empty Folder State */}
            {isEmptyFolder && (
              <div
                data-testid="more-vault-empty-state"
                className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-slate-950/40 px-6 py-12 text-center space-y-3"
              >
                <FolderOpen className="w-9 h-9 mx-auto text-slate-400" />
                <div className="space-y-1">
                  <h3 className="font-display text-base font-bold preps-text-primary">
                    {currentFolderName} has no items yet
                  </h3>
                  <p className="text-xs sm:text-sm preps-text-secondary max-w-lg mx-auto">
                    {isAuthorizedAdmin
                      ? `Upload PDFs, import a CBT Mock Test, create nested folders or rows, or import a multi-folder .zip right into ${currentFolderName}.`
                      : 'Check back soon — new Guess Papers, CBT Mock Tests, and curated PDFs are published here regularly.'}
                  </p>
                </div>

                {isAuthorizedAdmin && (
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => toggleAdminTool('upload-pdf', null)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500"
                    >
                      <FileUp className="w-3.5 h-3.5" />
                      <span>Upload PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleAdminTool('import-mock', null)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500"
                    >
                      <ClipboardCheck className="w-3.5 h-3.5" />
                      <span>Import Mock Test</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleAdminTool('import-zip', null)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 preps-text-primary"
                    >
                      <FileArchive className="w-3.5 h-3.5" />
                      <span>Import ZIP (Folders)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleAdminTool('new-row', null)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-slate-300 dark:border-slate-700 preps-text-primary"
                    >
                      <Rows3 className="w-3.5 h-3.5" />
                      <span>Create Row</span>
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
                Rename {renamingNode.kind === 'folder' ? 'Folder' : renamingNode.kind === 'row' ? 'Row' : renamingNode.kind === 'mock' ? 'Mock Test' : 'PDF'}
              </h3>
              <button
                type="button"
                onClick={() => setRenamingNode(null)}
                aria-label="Close rename modal"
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
                aria-label="Close move modal"
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="block text-xs font-semibold preps-text-secondary">
                  Destination Folder
                </label>
                <select
                  value={moveTargetId}
                  onChange={(e) => {
                    setMoveTargetId(e.target.value);
                    setMoveTargetRowId('');
                  }}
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
              </div>

              {moveDestinationRows.length > 0 && movingNode.kind !== 'row' && (
                <div className="space-y-1">
                  <label className="block text-xs font-semibold preps-text-secondary">
                    Destination Row (optional)
                  </label>
                  <select
                    value={moveTargetRowId}
                    onChange={(e) => setMoveTargetRowId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm preps-text-primary"
                  >
                    <option value="">No Row (Standard Grid)</option>
                    {moveDestinationRows.map((row) => (
                      <option key={row.id} value={row.id}>
                        Row: {row.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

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
