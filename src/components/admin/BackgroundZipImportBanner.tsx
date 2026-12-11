import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileArchive,
  Loader2,
  StopCircle,
  X,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useQuestionBankImport } from '../../context/QuestionBankImportContext';
import { isAuthorizedAdminEmail } from '../../utils/cohortSync';

/**
 * Compact floating bottom-left progress tray visible to authorized Admins across all routes
 * whenever Question Bank ZIP bundles are validating, uploading in the background, or finished.
 */
export function BackgroundZipImportBanner() {
  const { firebaseUser, isAdmin } = useAuth();
  const location = useLocation();
  const {
    jobs,
    summary,
    bannerDismissed,
    setBannerDismissed,
    cancelAllUploads,
    clearCompletedJobs,
  } = useQuestionBankImport();

  const [expanded, setExpanded] = useState(false);

  const authorized = isAdmin && isAuthorizedAdminEmail(firebaseUser?.email);
  if (!authorized || jobs.length === 0) return null;
  if (bannerDismissed && !summary.isWorking) return null;

  const activeJob =
    jobs.find((j) => j.status === 'uploading') ||
    jobs.find((j) => j.status === 'validating') ||
    jobs.find((j) => j.status === 'queued') ||
    jobs[jobs.length - 1];

  const isOnAdminPage = location.pathname === '/admin';

  return (
    <div
      data-testid="background-zip-import-banner"
      className="fixed bottom-20 sm:bottom-5 left-3.5 sm:left-5 z-[55] w-[min(92vw,360px)] rounded-2xl border shadow-2xl backdrop-blur-md overflow-hidden"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--surface-card) 94%, transparent)',
        borderColor: 'var(--border-strong)',
      }}
    >
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {summary.isWorking ? (
            <Loader2 className="w-4 h-4 animate-spin text-indigo-500 shrink-0" />
          ) : summary.failed > 0 ? (
            <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          )}
          <div className="min-w-0">
            <p className="text-xs font-bold preps-text-primary truncate">
              {summary.uploading > 0
                ? `Background ZIP Upload · ${summary.overallPercent}%`
                : summary.validating > 0 || summary.queued > 0
                  ? `Validating ${summary.validating + summary.queued} ZIP ${summary.validating + summary.queued === 1 ? 'bundle' : 'bundles'}...`
                  : summary.ready > 0
                    ? `${summary.ready} ZIP ${summary.ready === 1 ? 'bundle' : 'bundles'} ready to upload`
                    : `${summary.completed}/${summary.total} ZIPs imported`}
            </p>
            <p className="text-[11px] preps-text-secondary truncate">
              {activeJob?.handle
                ? `${activeJob.handle.summary.subject} — ${activeJob.handle.summary.chapter}`
                : activeJob?.fileName}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-label={expanded ? 'Collapse upload queue' : 'Expand upload queue'}
            className="p-1 rounded-lg preps-text-secondary hover:opacity-80 cursor-pointer"
          >
            {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </button>
          {!summary.isWorking && (
            <button
              type="button"
              onClick={() => {
                setBannerDismissed(true);
                if (summary.ready === 0 && summary.failed === 0) {
                  clearCompletedJobs();
                }
              }}
              aria-label="Dismiss background importer banner"
              className="p-1 rounded-lg preps-text-secondary hover:opacity-80 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Slim Batch Progress Bar */}
      {(summary.isWorking || summary.completed > 0) && (
        <div className="px-3.5 pb-2.5">
          <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full transition-all duration-200 ${
                summary.isWorking ? 'bg-indigo-600 dark:bg-indigo-400' : 'bg-emerald-500'
              }`}
              style={{ width: `${summary.overallPercent}%` }}
            />
          </div>
        </div>
      )}

      {expanded && (
        <div
          className="px-3.5 pb-3 pt-2 border-t space-y-2 max-h-60 overflow-y-auto"
          style={{ borderColor: 'var(--border-color)' }}
        >
          <div className="space-y-1.5">
            {jobs.map((job) => (
              <div
                key={job.id}
                className="flex items-center justify-between gap-2 text-[11px] px-2 py-1.5 rounded-lg preps-surface-subcard"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <FileArchive className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                  <span className="truncate font-semibold preps-text-primary">
                    {job.handle?.summary.chapter || job.fileName}
                  </span>
                </div>
                <span className="font-mono text-[10px] font-bold shrink-0 preps-text-secondary">
                  {job.status === 'uploading'
                    ? `${job.progress?.percent ?? 5}%`
                    : job.status === 'completed'
                      ? 'Done'
                      : job.status === 'validating'
                        ? 'Checking'
                        : job.status === 'ready'
                          ? 'Ready'
                          : job.status === 'failed'
                            ? 'Failed'
                            : job.status}
                </span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            {!isOnAdminPage ? (
              <Link
                to="/admin?tab=question-bank-zip"
                className="text-[11px] font-bold preps-text-accent hover:underline"
              >
                Open ZIP Importer →
              </Link>
            ) : (
              <span className="text-[11px] preps-text-secondary">
                Safe to switch tabs or browse freely
              </span>
            )}

            {summary.uploading > 0 && (
              <button
                type="button"
                onClick={cancelAllUploads}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
              >
                <StopCircle className="w-3.5 h-3.5" />
                Stop All
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
