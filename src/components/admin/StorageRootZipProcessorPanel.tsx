import { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Code2,
  Copy,
  FileArchive,
  FolderCheck,
  FolderX,
  Loader2,
  PauseCircle,
  Play,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ReusableCard } from '../ReusableCard';
import { ReusableButton } from '../ReusableButton';
import { useAuth } from '../../context/AuthContext';
import { usePlatformData } from '../../context/PlatformDataContext';
import { isAuthorizedAdminEmail } from '../../utils/cohortSync';
import {
  planRootZipArchiveMapping,
  type RootZipMappingSummary,
  type StorageRootZipObject,
  type ZipEntryPlan,
} from '../../utils/storageRootZipMapper';
import {
  inspectRootZipEntriesFast,
  listFirebaseStorageRootZips,
  processRootZipAndUploadToMaterials,
  type RootZipProcessProgress,
} from '../../utils/storageRootZipProcessor';
import type { ChapterRecord, SubjectRecord } from '../../types';
import { playClick, playSuccess } from '../../utils/soundEffects';

interface StorageRootZipProcessorPanelProps {
  subjects: SubjectRecord[];
  chapters: ChapterRecord[];
}

type PlanRowStatus = 'ready' | 'uploading' | 'published' | 'skipped' | 'error';

const TRACK_LABELS: Record<string, string> = {
  'cbse-9': 'CBSE Class 9',
  'cbse-10': 'CBSE Class 10',
  'cbse-11': 'CBSE Class 11 Board',
  'cbse-12': 'CBSE Class 12 Board',
  jee: 'JEE (96-Ch PCM)',
  neet: 'NEET UG (80-Ch)',
  unknown: 'Review Track',
};

function formatMb(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function StorageRootZipProcessorPanel({
  subjects,
  chapters,
}: StorageRootZipProcessorPanelProps) {
  const { firebaseUser, isAdmin } = useAuth();
  const { materials: existingMaterials } = usePlatformData();
  const authorized = isAdmin && isAuthorizedAdminEmail(firebaseUser?.email);

  const [scanning, setScanning] = useState(false);
  const [bucketName, setBucketName] = useState('gen-lang-client-0125433687.firebasestorage.app');
  const [rootZips, setRootZips] = useState<StorageRootZipObject[]>([]);
  const [ignoredFolders, setIgnoredFolders] = useState<string[]>([]);
  const [ignoredRootNonZipCount, setIgnoredRootNonZipCount] = useState(0);
  const [hasScanned, setHasScanned] = useState(false);

  const [previewLoadingZip, setPreviewLoadingZip] = useState<string | null>(null);
  const [activeSummary, setActiveSummary] = useState<RootZipMappingSummary | null>(null);
  const [activeZipObj, setActiveZipObj] = useState<StorageRootZipObject | null>(null);
  const [rowStatuses, setRowStatuses] = useState<Record<string, { status: PlanRowStatus; error?: string }>>({});
  const [planSearch, setPlanSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [visibleLimit, setVisibleLimit] = useState(80);

  const [skipAlreadyPublished, setSkipAlreadyPublished] = useState(true);
  const [deleteZipAfterSuccess, setDeleteZipAfterSuccess] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<RootZipProcessProgress | null>(null);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err' | 'info'; text: string } | null>(null);
  const [showCloudFunctionGuide, setShowCloudFunctionGuide] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const stopRef = useRef(false);

  const existingMaterialIds = useMemo(
    () => new Set(existingMaterials.map((m) => m.id)),
    [existingMaterials]
  );

  const existingSerials = useMemo(
    () =>
      existingMaterials
        .map((m) => m.serialCode)
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0),
    [existingMaterials]
  );

  const chaptersBySubject = useMemo(() => {
    const map = new Map<string, ChapterRecord[]>();
    for (const ch of chapters) {
      if (ch.id.includes('-master')) continue;
      const list = map.get(ch.subjectId) ?? [];
      list.push(ch);
      map.set(ch.subjectId, list);
    }
    return map;
  }, [chapters]);

  const filteredPlans = useMemo(() => {
    if (!activeSummary) return [];
    const q = planSearch.trim().toLowerCase();
    return activeSummary.plans.filter((p) => {
      if (subjectFilter !== 'all' && p.subjectId !== subjectFilter) return false;
      if (!q) return true;
      return `${p.serialCode} ${p.fileName} ${p.cleanTitle} ${p.subjectName} ${p.chapterName} ${p.resourceType} ${p.targetStoragePath}`
        .toLowerCase()
        .includes(q);
    });
  }, [activeSummary, planSearch, subjectFilter]);

  const selectedCount = useMemo(
    () => (activeSummary ? activeSummary.plans.filter((p) => p.selected).length : 0),
    [activeSummary]
  );

  const handleScanRootZips = async () => {
    playClick();
    setScanning(true);
    setBanner(null);
    try {
      const res = await listFirebaseStorageRootZips();
      setBucketName(res.bucket);
      setRootZips(res.rootZips);
      setIgnoredFolders(res.ignoredFolders);
      setIgnoredRootNonZipCount(res.ignoredRootNonZipCount);
      setHasScanned(true);
      setBanner({
        type: 'ok',
        text: `Found ${res.rootZips.length} root .zip archive(s) in ${res.bucket}. Completely ignored ${
          res.ignoredFolders.length > 0 ? res.ignoredFolders.join(', ') : 'materials/'
        } and all nested folders.`,
      });
    } catch (err) {
      setBanner({
        type: 'err',
        text:
          err instanceof Error
            ? `Storage root scan failed: ${err.message}`
            : 'Unable to list Firebase Storage root directory.',
      });
    } finally {
      setScanning(false);
    }
  };

  const handlePreviewZip = async (zipObj: StorageRootZipObject) => {
    playClick();
    setPreviewLoadingZip(zipObj.fullPath);
    setBanner(null);
    setRowStatuses({});
    setProgress(null);
    try {
      const { entries, method } = await inspectRootZipEntriesFast(zipObj);
      const summary = planRootZipArchiveMapping({
        zipName: zipObj.name,
        entryPaths: entries,
        subjects,
        chapters,
        existingSerials,
      });
      setActiveZipObj(zipObj);
      setActiveSummary(summary);
      setSubjectFilter('all');
      setPlanSearch('');
      setVisibleLimit(80);
      setBanner({
        type: 'info',
        text: `Mapped ${summary.mappedCount} PDFs from "${zipObj.name}" (${TRACK_LABELS[summary.detectedTrack] ?? summary.detectedTrack}) via ${
          method === 'range-central-dir' ? 'instant Central Directory scan' : 'archive scan'
        }. Review the Blueprint folders below, then click "Unpack & Upload Mapped PDFs" when satisfied.`,
      });
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to inspect root ZIP.',
      });
    } finally {
      setPreviewLoadingZip(null);
    }
  };

  const updatePlan = (planId: string, patch: Partial<ZipEntryPlan>) => {
    setActiveSummary((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        plans: prev.plans.map((p) => (p.id === planId ? { ...p, ...patch } : p)),
      };
    });
  };

  const toggleAllSelected = (selected: boolean) => {
    setActiveSummary((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        plans: prev.plans.map((p) => ({ ...p, selected })),
      };
    });
  };

  const handleProcessActiveZip = async () => {
    if (!authorized) {
      setBanner({
        type: 'err',
        text: 'Sign in with your authorized Admin account before processing Storage root ZIPs.',
      });
      return;
    }
    if (!activeZipObj || !activeSummary) return;

    playClick();
    stopRef.current = false;
    setProcessing(true);
    setBanner(null);

    try {
      const result = await processRootZipAndUploadToMaterials({
        zipObj: activeZipObj,
        plans: activeSummary.plans,
        existingMaterialIds: new Set(existingMaterialIds),
        skipAlreadyPublished,
        deleteRootZipAfterSuccess: deleteZipAfterSuccess,
        uploadedBy: firebaseUser?.email || 'admin@prepskm.in',
        shouldStop: () => stopRef.current,
        onProgress: (p) => setProgress(p),
        onPlanStatus: (planId, status, errorMsg) => {
          setRowStatuses((prev) => ({ ...prev, [planId]: { status, error: errorMsg } }));
        },
      });

      playSuccess();
      setBanner({
        type: result.failed > 0 ? 'info' : 'ok',
        text: `Processed "${activeZipObj.name}": ${result.uploaded} uploaded to materials/<subject>/<chapter>/, ${result.skippedExisting} already synced, ${result.failed} failed.${
          result.deletedRootZip ? ' Source root ZIP deleted.' : ''
        }`,
      });
      if (result.deletedRootZip) {
        setRootZips((prev) => prev.filter((z) => z.fullPath !== activeZipObj.fullPath));
      }
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'ZIP processing stopped with an error.',
      });
    } finally {
      setProcessing(false);
    }
  };

  const handleCopyDeployCmd = async () => {
    try {
      await navigator.clipboard.writeText('firebase deploy --only functions:processPrepskmRootZip');
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="space-y-6" data-testid="storage-root-zip-panel">
      {/* Header & 3 Strict Processing Rules */}
      <ReusableCard className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Cloud className="w-5 h-5 text-violet-500" />
              <h2 className="font-display text-lg font-bold text-[#0B1B3B] dark:text-white">
                Firebase Storage Root ZIP Processor (2026–27 Master Blueprint)
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Bucket: <span className="font-mono font-semibold text-violet-600 dark:text-violet-300">{bucketName}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ReusableButton
              variant="secondary"
              size="sm"
              data-testid="cloud-function-setup-toggle"
              onClick={() => {
                playClick();
                setShowCloudFunctionGuide((v) => !v);
              }}
            >
              <Code2 className="w-4 h-4" />
              Cloud Function Setup
            </ReusableButton>
            <ReusableButton
              variant="primary"
              size="sm"
              disabled={scanning || processing}
              data-testid="scan-root-zips-btn"
              onClick={() => void handleScanRootZips()}
            >
              {scanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              {scanning ? 'Scanning Root...' : 'Scan Storage Root ZIPs'}
            </ReusableButton>
          </div>
        </div>

        {/* 3 Hard Rules Strip */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl border border-violet-500/25 bg-violet-500/5 p-3 flex items-start gap-2.5">
            <FileArchive className="w-4 h-4 text-violet-500 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-[#0B1B3B] dark:text-white">1. Root Directory ZIPs Only</p>
              <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                Reads only top-level <span className="font-mono">.zip</span> files from the Storage bucket root.
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 flex items-start gap-2.5">
            <FolderX className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-[#0B1B3B] dark:text-white">2. Ignore materials/ Folder</p>
              <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                Completely ignores <span className="font-mono">materials/</span> and all subfolders — never re-scans or re-processes them.
              </p>
            </div>
          </div>
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3 flex items-start gap-2.5">
            <FolderCheck className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold text-[#0B1B3B] dark:text-white">3. Master Blueprint Mapping</p>
              <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                Unpacks PDFs into <span className="font-mono">materials/&lt;subject&gt;/&lt;chapter&gt;/</span> with unique Admin serial codes &amp; URL-only DB sync.
              </p>
            </div>
          </div>
        </div>

        {showCloudFunctionGuide && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/60 p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold text-[#0B1B3B] dark:text-white flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-violet-500" />
                Automated Firebase Cloud Function (2nd Gen Trigger) Ready in <span className="font-mono">functions/src/processRootZip.ts</span>
              </p>
              <button
                type="button"
                onClick={() => void handleCopyDeployCmd()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:opacity-90 font-mono"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedCmd ? 'Copied!' : 'Copy Deploy Cmd'}
              </button>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              Use the instant browser processor below right now without any CLI setup, or deploy the included <span className="font-mono">processPrepskmRootZip</span> Storage trigger on Firebase Blaze plan so future root <span className="font-mono">.zip</span> uploads unpack automatically in the cloud:
            </p>
            <pre className="p-2.5 rounded-lg bg-slate-950 text-emerald-300 font-mono text-[11px] overflow-x-auto">
              firebase deploy --only functions:processPrepskmRootZip
            </pre>
          </div>
        )}

        {banner && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-center gap-2 ${
              banner.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
                : banner.type === 'err'
                  ? 'bg-rose-50 border-rose-200 text-rose-900 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
                  : 'bg-blue-50 border-blue-200 text-blue-900 dark:bg-blue-950/40 dark:border-blue-800 dark:text-blue-200'
            }`}
          >
            {banner.type === 'err' ? (
              <ShieldAlert className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
        )}
      </ReusableCard>

      {/* Root ZIP Archives List */}
      <ReusableCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-[#0B1B3B] dark:text-white">
            Root Directory ZIP Archives ({rootZips.length})
          </h3>
          {hasScanned && (
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-700 dark:text-amber-300 font-semibold">
                Ignored Folders: {ignoredFolders.length > 0 ? ignoredFolders.join(', ') : 'materials/ (excluded)'}
              </span>
              {ignoredRootNonZipCount > 0 && (
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  Skipped {ignoredRootNonZipCount} non-ZIP root file(s)
                </span>
              )}
            </div>
          )}
        </div>

        {!hasScanned ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-3">
            <FileArchive className="w-9 h-9 text-violet-500 mx-auto" />
            <p className="text-sm font-semibold text-[#0B1B3B] dark:text-white">
              Click “Scan Storage Root ZIPs” to load root archives from Firebase Storage
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Only top-level <span className="font-mono">.zip</span> files are listed. Files inside <span className="font-mono">materials/</span> are completely ignored.
            </p>
          </div>
        ) : rootZips.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500">
            No <span className="font-mono">.zip</span> files found in the Firebase Storage root directory.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {rootZips.map((z) => {
              const isSelected = activeZipObj?.fullPath === z.fullPath;
              const isLoadingThis = previewLoadingZip === z.fullPath;
              return (
                <div
                  key={z.fullPath}
                  className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                    isSelected
                      ? 'border-violet-500 bg-violet-500/10'
                      : 'border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/50'
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-start gap-2">
                      <FileArchive className="w-4 h-4 text-violet-500 shrink-0 mt-0.5" />
                      <p className="text-xs font-bold text-[#0B1B3B] dark:text-white break-all">
                        {z.name}
                      </p>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                      Root path: /{z.fullPath} · {formatMb(z.sizeBytes)}
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-2">
                    <ReusableButton
                      variant={isSelected ? 'primary' : 'secondary'}
                      size="sm"
                      disabled={processing || Boolean(previewLoadingZip)}
                      data-testid="preview-root-zip-btn"
                      onClick={() => void handlePreviewZip(z)}
                    >
                      {isLoadingThis ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Search className="w-3.5 h-3.5" />
                      )}
                      {isLoadingThis ? 'Scanning ZIP...' : isSelected ? 'Re-Scan Mapping' : 'Preview Mapping'}
                    </ReusableButton>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </ReusableCard>

      {/* Review-First Blueprint Mapping Table & Upload Action */}
      {activeSummary && activeZipObj && (
        <ReusableCard className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-base font-bold text-[#0B1B3B] dark:text-white">
                  Blueprint Mapping Preview — {activeSummary.zipName}
                </h3>
                <span className="px-2 py-0.5 rounded-md bg-violet-500/15 text-violet-700 dark:text-violet-300 text-[11px] font-bold">
                  {TRACK_LABELS[activeSummary.detectedTrack] ?? activeSummary.detectedTrack}
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                {activeSummary.mappedCount} PDFs mapped ({activeSummary.highConfidenceCount} high confidence,{' '}
                {activeSummary.mediumConfidenceCount} medium, {activeSummary.reviewCount} review) ·{' '}
                {activeSummary.skippedCount} system/non-PDF entries skipped. Nothing uploads until you click Publish below.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {processing ? (
                <ReusableButton
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    stopRef.current = true;
                  }}
                >
                  <PauseCircle className="w-4 h-4 text-rose-500" />
                  Stop Queue
                </ReusableButton>
              ) : (
                <ReusableButton
                  variant="primary"
                  size="sm"
                  disabled={!authorized || selectedCount === 0}
                  data-testid="process-root-zip-btn"
                  onClick={() => void handleProcessActiveZip()}
                >
                  <Play className="w-4 h-4" />
                  Unpack &amp; Upload {selectedCount} Mapped PDFs
                </ReusableButton>
              )}
            </div>
          </div>

          {/* Options + Live Progress */}
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={skipAlreadyPublished}
                  onChange={(e) => setSkipAlreadyPublished(e.target.checked)}
                  className="rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                />
                Skip already-uploaded PDFs (safe resume)
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={deleteZipAfterSuccess}
                  onChange={(e) => setDeleteZipAfterSuccess(e.target.checked)}
                  className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
                />
                <span className="inline-flex items-center gap-1">
                  <Trash2 className="w-3.5 h-3.5 text-rose-500" />
                  Delete root ZIP after 100% success
                </span>
              </label>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => toggleAllSelected(true)}
                className="text-violet-600 dark:text-violet-400 hover:underline font-semibold"
              >
                Select All
              </button>
              <span className="text-slate-400">·</span>
              <button
                type="button"
                onClick={() => toggleAllSelected(false)}
                className="text-slate-500 hover:underline"
              >
                Deselect All
              </button>
            </div>
          </div>

          {progress && (
            <div className="rounded-xl border border-violet-500/30 bg-violet-500/10 p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2 font-semibold text-[#0B1B3B] dark:text-white">
                <span className="truncate">
                  {progress.phase === 'downloading'
                    ? `Downloading root ZIP (${progress.downloadPct}%): ${progress.currentFileName}`
                    : progress.phase === 'unpacking'
                      ? progress.currentFileName
                      : progress.phase === 'done'
                        ? `Completed ${progress.done} / ${progress.total} PDFs`
                        : `Uploading ${progress.done} / ${progress.total} — ${progress.currentFileName}`}
                </span>
                <span className="font-mono shrink-0">
                  {progress.phase === 'downloading'
                    ? `${progress.downloadPct}%`
                    : `${Math.round((progress.done / Math.max(1, progress.total)) * 100)}%`}
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-500 transition-all duration-300"
                  style={{
                    width: `${
                      progress.phase === 'downloading'
                        ? progress.downloadPct
                        : Math.round((progress.done / Math.max(1, progress.total)) * 100)
                    }%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Search & Subject Filter */}
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={planSearch}
                onChange={(e) => setPlanSearch(e.target.value)}
                placeholder="Filter by PDF name, chapter, serial code (PSKM-...), or target folder..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>
            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            >
              <option value="all">All Subjects ({activeSummary.mappedCount})</option>
              {subjects.map((s) => {
                const count = activeSummary.plans.filter((p) => p.subjectId === s.id).length;
                if (count === 0) return null;
                return (
                  <option key={s.id} value={s.id}>
                    {s.name} ({count})
                  </option>
                );
              })}
            </select>
          </div>

          {/* Editable Blueprint Mapping Table */}
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-100/80 dark:bg-slate-900/80 text-slate-600 dark:text-slate-300">
                <tr>
                  <th className="p-2.5 w-8">Use</th>
                  <th className="p-2.5">Admin Serial &amp; PDF Title</th>
                  <th className="p-2.5">Blueprint Subject</th>
                  <th className="p-2.5">Blueprint Chapter</th>
                  <th className="p-2.5">Section &amp; Destination</th>
                  <th className="p-2.5 w-24">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filteredPlans.slice(0, visibleLimit).map((plan) => {
                  const subjChapters = chaptersBySubject.get(plan.subjectId) ?? chapters;
                  const rowState = rowStatuses[plan.id];
                  const alreadyInDb = existingMaterialIds.has(plan.id);
                  return (
                    <tr key={plan.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                      <td className="p-2.5 align-top">
                        <input
                          type="checkbox"
                          checked={plan.selected}
                          disabled={processing}
                          onChange={(e) => updatePlan(plan.id, { selected: e.target.checked })}
                          className="rounded border-slate-300 text-violet-600"
                        />
                      </td>
                      <td className="p-2.5 align-top space-y-1 max-w-[260px]">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-violet-500/15 text-violet-700 dark:text-violet-300 font-bold">
                            {plan.serialCode}
                          </span>
                          <span className="text-[10px] text-slate-500">{plan.cohorts.join(', ')}</span>
                        </div>
                        <p className="font-semibold text-[#0B1B3B] dark:text-white truncate" title={plan.cleanTitle}>
                          {plan.cleanTitle}
                        </p>
                        <p className="text-[10px] text-slate-500 font-mono truncate" title={plan.innerPath}>
                          {plan.innerPath}
                        </p>
                      </td>
                      <td className="p-2.5 align-top">
                        <select
                          value={plan.subjectId}
                          disabled={processing}
                          onChange={(e) => {
                            const nextSubId = e.target.value;
                            const nextSubName = subjects.find((s) => s.id === nextSubId)?.name ?? nextSubId;
                            const nextCh = (chaptersBySubject.get(nextSubId) ?? [])[0];
                            updatePlan(plan.id, {
                              subjectId: nextSubId,
                              subjectName: nextSubName,
                              chapterId: nextCh?.id ?? plan.chapterId,
                              chapterName: nextCh?.name ?? plan.chapterName,
                              targetStoragePath: `materials/${nextSubId}/${nextCh?.id ?? plan.chapterId}/${plan.id}_${plan.fileName}`,
                            });
                          }}
                          className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs max-w-[140px]"
                        >
                          {subjects.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-2.5 align-top">
                        <select
                          value={plan.chapterId}
                          disabled={processing}
                          onChange={(e) => {
                            const nextCh = subjChapters.find((c) => c.id === e.target.value);
                            if (!nextCh) return;
                            updatePlan(plan.id, {
                              chapterId: nextCh.id,
                              chapterName: nextCh.name,
                              targetStoragePath: `materials/${plan.subjectId}/${nextCh.id}/${plan.id}_${plan.fileName}`,
                            });
                          }}
                          className="px-2 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs max-w-[200px]"
                        >
                          {subjChapters.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="p-2.5 align-top space-y-1 max-w-[220px]">
                        <span className="inline-block px-2 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-blue-300 font-semibold text-[10px]">
                          {plan.resourceType}
                        </span>
                        <p className="text-[10px] font-mono text-slate-500 truncate" title={plan.targetStoragePath}>
                          {plan.targetStoragePath}
                        </p>
                      </td>
                      <td className="p-2.5 align-top">
                        {rowState?.status === 'published' ? (
                          <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                            <ShieldCheck className="w-3.5 h-3.5" /> Uploaded
                          </span>
                        ) : rowState?.status === 'uploading' ? (
                          <span className="inline-flex items-center gap-1 text-violet-500 font-semibold">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Uploading
                          </span>
                        ) : rowState?.status === 'skipped' || alreadyInDb ? (
                          <span className="text-slate-500 font-medium">Synced</span>
                        ) : rowState?.status === 'error' ? (
                          <span className="text-rose-500 font-semibold" title={rowState.error}>
                            Error
                          </span>
                        ) : (
                          <span className="text-emerald-600 dark:text-emerald-400">Ready</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {filteredPlans.length > visibleLimit && (
            <div className="text-center">
              <ReusableButton
                variant="secondary"
                size="sm"
                onClick={() => setVisibleLimit((n) => n + 100)}
              >
                Show More ({filteredPlans.length - visibleLimit} remaining)
              </ReusableButton>
            </div>
          )}
        </ReusableCard>
      )}
    </div>
  );
}
