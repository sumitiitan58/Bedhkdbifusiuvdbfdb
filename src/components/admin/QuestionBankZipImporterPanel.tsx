import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  Download,
  FileArchive,
  Layers,
  Loader2,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  StopCircle,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { ReusableCard } from '../ReusableCard';
import { ReusableButton } from '../ReusableButton';
import { useAuth } from '../../context/AuthContext';
import { useQuestionBankImport, type ZipImportJob } from '../../context/QuestionBankImportContext';
import { isAuthorizedAdminEmail } from '../../utils/cohortSync';
import { formatZipBytes } from '../../utils/questionBankImportQueue';
import {
  createSampleV2BundleZipBlob,
  deleteStoredQuestionBank,
  fetchStoredQuestionBanksAndQuestions,
  QUESTION_BANKS_UPDATED_EVENT,
} from '../../services/questionBankService';
import type {
  Difficulty,
  QuestionType,
  StoredQuestionBankMeta,
} from '../../utils/questionBankBundle';
import { playClick } from '../../utils/soundEffects';

const TYPE_META: Record<QuestionType, { label: string; color: string }> = {
  SCQ: { label: 'SCQ (Single Choice)', color: 'bg-blue-500/15 text-blue-700 dark:text-blue-300 border-blue-500/30' },
  MCQ: { label: 'MCQ (Multi-Correct)', color: 'bg-violet-500/15 text-violet-700 dark:text-violet-300 border-violet-500/30' },
  NUMERICAL: { label: 'Numerical / Integer', color: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
  AR: { label: 'Assertion–Reason', color: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
};

const DIFF_META: Record<Difficulty, { label: string; color: string }> = {
  EASY: { label: 'Easy', color: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' },
  MEDIUM: { label: 'Medium', color: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' },
  HARD: { label: 'Hard', color: 'bg-rose-500/15 text-rose-700 dark:text-rose-300' },
};

function statusBadge(status: ZipImportJob['status']) {
  switch (status) {
    case 'queued':
      return { label: 'Queued', cls: 'bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300' };
    case 'validating':
      return { label: 'Validating...', cls: 'bg-sky-500/15 text-sky-700 dark:text-sky-300' };
    case 'ready':
      return { label: 'Validated · Ready', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' };
    case 'uploading':
      return { label: 'Uploading in Background', cls: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300' };
    case 'completed':
      return { label: 'Imported Live', cls: 'bg-emerald-500/20 text-emerald-800 dark:text-emerald-200' };
    case 'cancelled':
      return { label: 'Cancelled', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' };
    case 'failed':
      return { label: 'Validation / Upload Failed', cls: 'bg-rose-500/15 text-rose-700 dark:text-rose-300' };
  }
}

export function QuestionBankZipImporterPanel() {
  const { firebaseUser, isAdmin } = useAuth();
  const authorized = isAdmin && isAuthorizedAdminEmail(firebaseUser?.email);

  const {
    jobs,
    summary,
    lastFeedback,
    clearFeedback,
    enqueueZipFiles,
    startBatchUpload,
    uploadSingleJob,
    retryJob,
    cancelCurrentUpload,
    cancelAllUploads,
    removeJob,
    clearCompletedJobs,
    clearAllJobs,
  } = useQuestionBankImport();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [autoUploadOnDrop, setAutoUploadOnDrop] = useState(false);
  const [expandedJobIds, setExpandedJobIds] = useState<Record<string, boolean>>({});
  const [localToast, setLocalToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [storedBanks, setStoredBanks] = useState<StoredQuestionBankMeta[]>([]);
  const [loadingBanks, setLoadingBanks] = useState(true);
  const [deletingBankId, setDeletingBankId] = useState<string | null>(null);
  const [downloadingSample, setDownloadingSample] = useState(false);

  const refreshBanks = useCallback(async () => {
    setLoadingBanks(true);
    try {
      const res = await fetchStoredQuestionBanksAndQuestions();
      setStoredBanks(res.banks);
    } finally {
      setLoadingBanks(false);
    }
  }, []);

  useEffect(() => {
    void refreshBanks();
    const handler = () => void refreshBanks();
    window.addEventListener(QUESTION_BANKS_UPDATED_EVENT, handler);
    return () => window.removeEventListener(QUESTION_BANKS_UPDATED_EVENT, handler);
  }, [refreshBanks]);

  const handleSelectFiles = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    setLocalToast(null);
    const added = await enqueueZipFiles(files, { autoUpload: autoUploadOnDrop });
    if (added > 0 && fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDownloadSampleZip = async () => {
    playClick();
    setDownloadingSample(true);
    try {
      const blob = await createSampleV2BundleZipBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'Units_and_Dimensions_Sample_v2_Questions_Bundle.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setLocalToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to generate sample ZIP.',
      });
    } finally {
      setDownloadingSample(false);
    }
  };

  const handleDeleteBank = async (bank: StoredQuestionBankMeta) => {
    if (bank.isSample || !authorized) return;
    playClick();
    setDeletingBankId(bank.bankId);
    try {
      await deleteStoredQuestionBank(bank.bankId);
      setLocalToast({
        type: 'ok',
        text: `Removed Question Bank "${bank.chapter}" (${bank.totalQuestions} questions).`,
      });
      await refreshBanks();
    } catch (err) {
      setLocalToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Delete failed.',
      });
    } finally {
      setDeletingBankId(null);
    }
  };

  if (!authorized) {
    return (
      <ReusableCard className="p-6 text-center space-y-2">
        <ShieldAlert className="w-8 h-8 text-rose-500 mx-auto" />
        <h3 className="font-display text-lg font-bold text-[#0F214D] dark:text-white">
          Admin Authorization Required
        </h3>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Sign in with an authorized Prepskm admin Google account to import Question Bank ZIP bundles.
        </p>
      </ReusableCard>
    );
  }

  const activeToast = localToast || lastFeedback;

  return (
    <div className="space-y-6" data-testid="question-bank-zip-importer-panel">
      {/* Header & Bulk Dropzone Card */}
      <ReusableCard className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Bulk Multi-ZIP · Background Queue · Universal v1.0 &amp; v2.0
            </p>
            <h2 className="font-display text-2xl font-extrabold text-[#0F214D] dark:text-white mt-0.5">
              Question Bank Bulk ZIP Importer
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              Drop or select <strong>multiple <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-xs">.zip</code> bundles at once</strong>. Uploads run continuously in the background even if you switch Admin tabs or browse <code className="text-xs">/dpp</code> and <code className="text-xs">/cbt-mocks</code>.
            </p>
          </div>
          <ReusableButton
            variant="secondary"
            size="sm"
            onClick={handleDownloadSampleZip}
            disabled={downloadingSample}
          >
            {downloadingSample ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            Sample v2.0 ZIP
          </ReusableButton>
        </div>

        {/* Inline Toast Banner */}
        {activeToast && (
          <div
            role="status"
            className={`rounded-xl px-4 py-3 text-sm font-medium flex items-start justify-between gap-2.5 border ${
              activeToast.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
            }`}
          >
            <div className="flex items-start gap-2">
              {activeToast.type === 'ok' ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-5 h-5 shrink-0 mt-0.5" />
              )}
              <span>{activeToast.text}</span>
            </div>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => {
                setLocalToast(null);
                clearFeedback();
              }}
              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Multi-ZIP Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
              void handleSelectFiles(e.dataTransfer.files);
            }
          }}
          className={`rounded-2xl border-2 border-dashed p-6 sm:p-8 text-center transition-colors ${
            dragActive
              ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30'
              : 'border-slate-300 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".zip,application/zip"
            multiple
            data-testid="bulk-zip-file-input"
            className="hidden"
            onChange={(e) => void handleSelectFiles(e.target.files)}
          />
          <FileArchive className="w-10 h-10 text-indigo-600 dark:text-indigo-400 mx-auto mb-3" />
          <h3 className="font-display text-base font-bold text-[#0F214D] dark:text-white">
            Drop one or multiple Question Bank{' '}
            <span className="text-indigo-600 dark:text-indigo-400">.zip</span> bundles here
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-xl mx-auto">
            Supports multi-chapter bundles, SCQ, MCQ (with partial marking), NUMERICAL (with tolerance), and Assertion–Reason (AR). Add more ZIPs anytime even while a background upload is running.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <ReusableButton
              size="sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="w-4 h-4" />
              Select Multiple .zip Bundles
            </ReusableButton>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none px-3 py-1.5 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700">
              <input
                type="checkbox"
                checked={autoUploadOnDrop}
                onChange={(e) => setAutoUploadOnDrop(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              Auto-upload in background immediately after validation
            </label>
          </div>
        </div>

        {/* Bulk Queue Toolbar & Overall Progress */}
        {jobs.length > 0 && (
          <div
            data-testid="bulk-zip-queue-panel"
            className="rounded-2xl border border-indigo-200 dark:border-indigo-800/70 bg-white dark:bg-[#0D1323] p-4 sm:p-5 space-y-4"
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg font-extrabold text-[#0F214D] dark:text-white">
                    Bulk Upload Queue ({jobs.length} {jobs.length === 1 ? 'ZIP' : 'ZIPs'})
                  </h3>
                  {summary.uploading > 0 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-bold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Running in Background · {summary.overallPercent}%
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Ready: <strong>{summary.ready}</strong> · Uploading: <strong>{summary.uploading}</strong> · Completed: <strong>{summary.completed}</strong>
                  {summary.failed > 0 ? (
                    <>
                      {' '}
                      · Failed: <strong className="text-rose-600 dark:text-rose-400">{summary.failed}</strong>
                    </>
                  ) : null}
                  {summary.totalQuestions > 0 ? (
                    <>
                      {' '}
                      · Questions: <strong>{summary.completedQuestions}/{summary.totalQuestions}</strong>
                    </>
                  ) : null}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {summary.ready > 0 && (
                  <ReusableButton
                    size="sm"
                    onClick={() => {
                      playClick();
                      startBatchUpload();
                    }}
                  >
                    <Play className="w-4 h-4" />
                    {summary.uploading > 0
                      ? `Queue All Ready (${summary.ready})`
                      : `Upload All ${summary.ready} Ready ZIP${summary.ready === 1 ? '' : 's'} in Background`}
                  </ReusableButton>
                )}

                {summary.uploading > 0 && (
                  <ReusableButton
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      playClick();
                      cancelAllUploads();
                    }}
                  >
                    <StopCircle className="w-4 h-4 text-rose-500" />
                    Stop Batch
                  </ReusableButton>
                )}

                {(summary.completed > 0 || summary.cancelled > 0) && (
                  <ReusableButton
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      playClick();
                      clearCompletedJobs();
                    }}
                  >
                    Clear Done
                  </ReusableButton>
                )}

                {summary.uploading === 0 && (
                  <ReusableButton
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      playClick();
                      clearAllJobs();
                    }}
                  >
                    Clear Queue
                  </ReusableButton>
                )}
              </div>
            </div>

            {/* Batch Overall Progress Bar */}
            {(summary.isWorking || summary.completed > 0) && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold text-[#0F214D] dark:text-white">
                  <span>
                    Overall Batch Progress ({summary.completed}/{summary.total} ZIPs done)
                  </span>
                  <span>{summary.overallPercent}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${
                      summary.isWorking ? 'bg-indigo-600 dark:bg-indigo-400' : 'bg-emerald-500'
                    }`}
                    style={{ width: `${summary.overallPercent}%` }}
                  />
                </div>
              </div>
            )}

            {/* Individual Queued ZIP Cards */}
            <div className="space-y-3">
              {jobs.map((job) => {
                const badge = statusBadge(job.status);
                const isExpanded = Boolean(expandedJobIds[job.id]);
                const h = job.handle;

                return (
                  <div
                    key={job.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${badge.cls}`}>
                            {badge.label}
                          </span>
                          {h && (
                            <span className="px-2 py-0.5 rounded-md text-[11px] font-mono font-bold bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                              v{h.summary.schemaVersion}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            {formatZipBytes(job.fileSizeBytes)} · {job.fileName}
                          </span>
                        </div>

                        {h ? (
                          <>
                            <h4 className="font-display text-base font-extrabold text-[#0F214D] dark:text-white">
                              {h.summary.subject} — {h.summary.chapter}
                            </h4>
                            <p className="text-xs text-slate-600 dark:text-slate-400">
                              Exam: <strong>{h.summary.exam}</strong> ·{' '}
                              <strong>{h.summary.totalQuestions} Qs</strong> ({h.summary.totalQuestions * 2} WebPs) ·{' '}
                              {h.summary.chapters.length} {h.summary.chapters.length === 1 ? 'chapter' : 'chapters'} ·{' '}
                              {h.summary.topics.length} topics
                            </p>
                          </>
                        ) : (
                          <h4 className="font-display text-sm font-bold text-[#0F214D] dark:text-white truncate">
                            {job.fileName}
                          </h4>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {job.status === 'ready' && (
                          <ReusableButton
                            size="sm"
                            onClick={() => {
                              playClick();
                              uploadSingleJob(job.id);
                            }}
                          >
                            <Upload className="w-3.5 h-3.5" />
                            Upload
                          </ReusableButton>
                        )}
                        {job.status === 'uploading' && (
                          <ReusableButton
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              playClick();
                              cancelCurrentUpload();
                            }}
                          >
                            Cancel
                          </ReusableButton>
                        )}
                        {(job.status === 'failed' || job.status === 'cancelled') && (
                          <ReusableButton
                            variant="secondary"
                            size="sm"
                            onClick={() => {
                              playClick();
                              void retryJob(job.id);
                            }}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Retry
                          </ReusableButton>
                        )}
                        {h && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedJobIds((prev) => ({
                                ...prev,
                                [job.id]: !prev[job.id],
                              }))
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            {isExpanded ? (
                              <>
                                Hide Preview <ChevronUp className="w-3.5 h-3.5" />
                              </>
                            ) : (
                              <>
                                Details <ChevronDown className="w-3.5 h-3.5" />
                              </>
                            )}
                          </button>
                        )}
                        {job.status !== 'uploading' && (
                          <button
                            type="button"
                            aria-label={`Remove ${job.fileName}`}
                            onClick={() => removeJob(job.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Multi-Chapter Chips */}
                    {h && h.summary.chapters.length > 1 && (
                      <div className="flex flex-wrap gap-1.5">
                        {h.summary.chapters.map((ch) => (
                          <span
                            key={ch}
                            className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20"
                          >
                            {ch}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Per-ZIP Upload Progress Bar */}
                    {job.progress && (job.status === 'uploading' || job.status === 'completed') && (
                      <div className="rounded-lg border border-indigo-200/70 dark:border-indigo-800/60 bg-indigo-50/50 dark:bg-indigo-950/25 p-3 space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-bold text-[#0F214D] dark:text-white">
                          <span className="flex items-center gap-1.5 truncate">
                            {job.status === 'uploading' && (
                              <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-600 shrink-0" />
                            )}
                            {job.progress.phase === 'uploading-images'
                              ? `Uploading WebP Crops (${job.progress.uploadedImages}/${job.progress.totalImages})`
                              : job.progress.phase === 'writing-database'
                                ? `Writing Question Documents (${job.progress.writtenDocs}/${job.progress.totalDocs})`
                                : `Imported ${job.progress.totalDocs} Questions Live`}
                          </span>
                          <span className="shrink-0">{job.progress.percent}%</span>
                        </div>
                        <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-200 ${
                              job.status === 'completed'
                                ? 'bg-emerald-500'
                                : 'bg-indigo-600 dark:bg-indigo-400'
                            }`}
                            style={{ width: `${job.progress.percent}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-400 truncate">
                          {job.progress.currentItem}
                          {job.progress.retriedCount > 0
                            ? ` · ${job.progress.retriedCount} retries recovered`
                            : ''}
                        </p>
                      </div>
                    )}

                    {/* Validation Errors / Warnings */}
                    {job.errors.length > 0 && (
                      <div className="rounded-lg border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-3 space-y-1">
                        <div className="flex items-center gap-1.5 text-rose-700 dark:text-rose-300 font-bold text-xs">
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>
                            {job.errors.length} {job.errors.length === 1 ? 'Issue' : 'Issues'}
                          </span>
                        </div>
                        <ul className="list-disc pl-4 space-y-0.5 text-xs text-rose-700 dark:text-rose-300">
                          {job.errors.slice(0, 6).map((err, idx) => (
                            <li key={idx}>{err}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {job.warnings.length > 0 && (
                      <div className="rounded-lg border border-amber-300/80 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 p-2.5 text-[11px] text-amber-800 dark:text-amber-200 space-y-0.5">
                        {job.warnings.map((w, idx) => (
                          <p key={idx}>• {w}</p>
                        ))}
                      </div>
                    )}

                    {/* Expandable Breakdown + Sample Crops Preview */}
                    {isExpanded && h && (
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div className="rounded-lg bg-white dark:bg-slate-950/60 p-3 border border-slate-200/80 dark:border-slate-800 space-y-2">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Breakdown by Type
                            </p>
                            <div className="grid grid-cols-2 gap-1.5">
                              {(['SCQ', 'MCQ', 'NUMERICAL', 'AR'] as QuestionType[]).map((t) => (
                                <div
                                  key={t}
                                  className={`px-2 py-1 rounded border text-xs font-bold flex items-center justify-between ${TYPE_META[t].color}`}
                                >
                                  <span>{t}</span>
                                  <span>{h.summary.typeCounts[t]}</span>
                                </div>
                              ))}
                            </div>
                          </div>

                          <div className="rounded-lg bg-white dark:bg-slate-950/60 p-3 border border-slate-200/80 dark:border-slate-800 space-y-2">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Breakdown by Difficulty
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                              {(['EASY', 'MEDIUM', 'HARD'] as Difficulty[]).map((d) => (
                                <div
                                  key={d}
                                  className={`px-2.5 py-1 rounded text-xs font-bold flex items-center gap-1.5 ${DIFF_META[d].color}`}
                                >
                                  <span>{DIFF_META[d].label}</span>
                                  <span>{h.summary.difficultyCounts[d]}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>

                        {job.samplePreviews.length > 0 && (
                          <div className="space-y-2">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Verified Crop Preview (First {job.samplePreviews.length} Questions)
                            </p>
                            {job.samplePreviews.map((sp) => (
                              <div
                                key={sp.id}
                                className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 bg-white dark:bg-slate-950/60 space-y-2"
                              >
                                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                                  <span className="font-mono text-indigo-600 dark:text-indigo-400">{sp.id}</span>
                                  <span className={`px-2 py-0.5 rounded border ${TYPE_META[sp.type].color}`}>{sp.type}</span>
                                  <span className={`px-2 py-0.5 rounded ${DIFF_META[sp.difficulty].color}`}>{sp.difficulty}</span>
                                  <span className="text-slate-600 dark:text-slate-300">{sp.topic}</span>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                                  <div className="rounded border border-slate-200 dark:border-slate-700 bg-white p-2">
                                    <p className="text-[10px] font-bold text-slate-500 mb-1">Question (_q.webp)</p>
                                    <img src={sp.qUrl} alt={`${sp.id} question preview`} className="w-full max-h-40 object-contain" />
                                  </div>
                                  <div className="rounded border border-slate-200 dark:border-slate-700 bg-white p-2">
                                    <p className="text-[10px] font-bold text-emerald-700 mb-1">Solution (_sol.webp)</p>
                                    <img src={sp.solUrl} alt={`${sp.id} solution preview`} className="w-full max-h-40 object-contain" />
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </ReusableCard>

      {/* Imported Question Banks Registry */}
      <ReusableCard className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h3 className="font-display text-lg font-bold text-[#0F214D] dark:text-white">
              Stored Question Banks ({storedBanks.length})
            </h3>
          </div>
          <ReusableButton variant="secondary" size="sm" onClick={() => void refreshBanks()} disabled={loadingBanks}>
            <RefreshCw className={`w-4 h-4 ${loadingBanks ? 'animate-spin' : ''}`} />
            Refresh
          </ReusableButton>
        </div>

        {loadingBanks ? (
          <div className="py-10 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading stored question banks...
          </div>
        ) : storedBanks.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">
            No question banks stored yet. Upload one or more .zip bundles above to populate Storage, /dpp, and /cbt-mocks.
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {storedBanks.map((bank) => (
              <div
                key={bank.bankId}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                          {bank.subject}
                        </span>
                        <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-200/80 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {bank.exam}
                        </span>
                        {bank.isSample && (
                          <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            Built-in Sample
                          </span>
                        )}
                      </div>
                      <h4 className="font-display font-bold text-base text-[#0F214D] dark:text-white mt-1">
                        {bank.chapter}
                      </h4>
                    </div>
                    {!bank.isSample && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteBank(bank)}
                        disabled={deletingBankId === bank.bankId}
                        aria-label={`Delete ${bank.chapter}`}
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                      >
                        {deletingBankId === bank.bankId ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                      </button>
                    )}
                  </div>

                  {bank.chapters && bank.chapters.length > 1 && (
                    <div className="flex flex-wrap gap-1">
                      {bank.chapters.slice(0, 6).map((ch) => (
                        <span
                          key={ch}
                          className="px-2 py-0.5 rounded text-[10px] font-semibold bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                        >
                          {ch}
                        </span>
                      ))}
                      {bank.chapters.length > 6 && (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold text-slate-500">
                          +{bank.chapters.length - 6} more
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1 font-bold">
                      <Layers className="w-3.5 h-3.5 text-indigo-500" />
                      {bank.totalQuestions} Qs
                    </span>
                    <span>·</span>
                    <span>SCQ: {bank.typeCounts?.SCQ ?? 0}</span>
                    <span>MCQ: {bank.typeCounts?.MCQ ?? 0}</span>
                    <span>NUM: {bank.typeCounts?.NUMERICAL ?? 0}</span>
                    <span>AR: {bank.typeCounts?.AR ?? 0}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>Targets: {(bank.targets || ['STORAGE', 'DPP', 'MOCK']).join(' · ')}</span>
                  <span className="font-mono">v{bank.schemaVersion || '2.0'}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </ReusableCard>
    </div>
  );
}
