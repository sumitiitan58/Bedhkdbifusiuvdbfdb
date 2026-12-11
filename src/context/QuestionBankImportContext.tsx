import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useAuth } from './AuthContext';
import { isAuthorizedAdminEmail } from '../utils/cohortSync';
import {
  importValidatedQuestionBankBundle,
  inspectQuestionBankZipFile,
  type BundleUploadProgress,
  type BundleUploadResult,
  type ParsedZipBundleHandle,
} from '../services/questionBankService';
import {
  isDuplicateZipFile,
  pickNextUploadableJobId,
  summarizeZipImportQueue,
  type ZipImportJobStatus,
  type ZipImportQueueSummary,
} from '../utils/questionBankImportQueue';
import type { Difficulty, QuestionType } from '../utils/questionBankBundle';
import { playSuccess } from '../utils/soundEffects';

export interface SampleCropPreview {
  id: string;
  type: QuestionType;
  topic: string;
  difficulty: Difficulty;
  qUrl: string;
  solUrl: string;
}

export interface ZipImportJob {
  id: string;
  file: File;
  fileName: string;
  fileSizeBytes: number;
  addedAt: number;
  status: ZipImportJobStatus;
  handle: ParsedZipBundleHandle | null;
  samplePreviews: SampleCropPreview[];
  errors: string[];
  warnings: string[];
  progress: BundleUploadProgress | null;
  result: BundleUploadResult | null;
}

interface EnqueueOptions {
  autoUpload?: boolean;
}

interface QuestionBankImportContextValue {
  jobs: ZipImportJob[];
  summary: ZipImportQueueSummary;
  bannerDismissed: boolean;
  setBannerDismissed: (dismissed: boolean) => void;
  lastFeedback: { type: 'ok' | 'err'; text: string } | null;
  clearFeedback: () => void;
  enqueueZipFiles: (files: FileList | File[], options?: EnqueueOptions) => Promise<number>;
  startBatchUpload: () => void;
  uploadSingleJob: (id: string) => void;
  retryJob: (id: string) => Promise<void>;
  cancelCurrentUpload: () => void;
  cancelAllUploads: () => void;
  removeJob: (id: string) => void;
  clearCompletedJobs: () => void;
  clearAllJobs: () => void;
}

const QuestionBankImportContext = createContext<QuestionBankImportContextValue | undefined>(
  undefined
);

function revokeJobPreviews(job: ZipImportJob): void {
  for (const p of job.samplePreviews) {
    if (p.qUrl.startsWith('blob:')) URL.revokeObjectURL(p.qUrl);
    if (p.solUrl.startsWith('blob:')) URL.revokeObjectURL(p.solUrl);
  }
}

async function buildSamplePreviews(handle: ParsedZipBundleHandle): Promise<SampleCropPreview[]> {
  const previews: SampleCropPreview[] = [];
  for (const q of handle.bundle.questions.slice(0, 2)) {
    const qPath = handle.resolvedImagePaths.get(q.questionImage) || q.questionImage;
    const solPath = handle.resolvedImagePaths.get(q.solutionImage) || q.solutionImage;
    const qFile = handle.zip.file(qPath);
    const solFile = handle.zip.file(solPath);
    if (qFile && solFile) {
      try {
        const [qBlob, solBlob] = await Promise.all([qFile.async('blob'), solFile.async('blob')]);
        previews.push({
          id: q.id,
          type: q.type,
          topic: q.topic,
          difficulty: q.difficulty,
          qUrl: URL.createObjectURL(qBlob),
          solUrl: URL.createObjectURL(solBlob),
        });
      } catch {
        // Non-fatal preview skip
      }
    }
  }
  return previews;
}

export function QuestionBankImportProvider({ children }: { children: ReactNode }) {
  const { firebaseUser, isAdmin } = useAuth();
  const authorized = isAdmin && isAuthorizedAdminEmail(firebaseUser?.email);

  const [jobs, setJobs] = useState<ZipImportJob[]>([]);
  const [bannerDismissed, setBannerDismissed] = useState(false);
  const [lastFeedback, setLastFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const jobsRef = useRef<ZipImportJob[]>([]);
  const uploadingLoopActiveRef = useRef(false);
  const cancelCurrentRef = useRef(false);
  const cancelAllRef = useRef(false);
  const pendingAutoUploadRef = useRef(false);
  const singleTargetQueueRef = useRef<string[]>([]);

  useEffect(() => {
    jobsRef.current = jobs;
  }, [jobs]);

  // Revoke any remaining blob URLs on provider unmount
  useEffect(() => {
    return () => {
      for (const job of jobsRef.current) {
        revokeJobPreviews(job);
      }
    };
  }, []);

  const updateJob = useCallback((id: string, updater: (job: ZipImportJob) => ZipImportJob) => {
    setJobs((prev) => {
      const next = prev.map((j) => (j.id === id ? updater(j) : j));
      jobsRef.current = next;
      return next;
    });
  }, []);

  const runUploadLoop = useCallback(async () => {
    if (uploadingLoopActiveRef.current || !authorized) return;
    uploadingLoopActiveRef.current = true;
    cancelAllRef.current = false;

    let completedInRun = 0;
    let totalQuestionsInRun = 0;
    let failedInRun = 0;

    try {
      while (!cancelAllRef.current) {
        let nextId: string | null = null;

        while (singleTargetQueueRef.current.length > 0 && !nextId) {
          const candidateId = singleTargetQueueRef.current.shift()!;
          const found = jobsRef.current.find((j) => j.id === candidateId && j.status === 'ready');
          if (found) nextId = found.id;
        }

        if (!nextId) {
          nextId = pickNextUploadableJobId(jobsRef.current);
        }

        if (!nextId) {
          // If files are still validating and auto-upload is requested, wait briefly for them
          const stillValidating = jobsRef.current.some(
            (j) => j.status === 'queued' || j.status === 'validating'
          );
          if (stillValidating && pendingAutoUploadRef.current) {
            await new Promise((r) => window.setTimeout(r, 250));
            continue;
          }
          break;
        }

        const job = jobsRef.current.find((j) => j.id === nextId);
        if (!job || !job.handle) {
          updateJob(nextId, (j) => ({
            ...j,
            status: 'failed',
            errors: ['Missing validated bundle handle. Please retry validation.'],
          }));
          failedInRun += 1;
          continue;
        }

        cancelCurrentRef.current = false;
        setBannerDismissed(false);
        updateJob(job.id, (j) => ({
          ...j,
          status: 'uploading',
          errors: [],
          progress: {
            phase: 'uploading-images',
            uploadedImages: 0,
            totalImages: j.handle ? j.handle.summary.totalQuestions * 2 : 0,
            retriedCount: 0,
            writtenDocs: 0,
            totalDocs: j.handle ? j.handle.summary.totalQuestions : 0,
            currentItem: 'Starting background upload...',
            percent: 5,
          },
        }));

        try {
          const result = await importValidatedQuestionBankBundle({
            handle: job.handle,
            uploadedBy: firebaseUser?.email || 'admin@prepskm.in',
            onProgress: (p) => {
              updateJob(job.id, (j) => ({ ...j, progress: p }));
            },
            shouldCancel: () => cancelCurrentRef.current || cancelAllRef.current,
          });

          completedInRun += 1;
          totalQuestionsInRun += result.questions.length;
          updateJob(job.id, (j) => ({
            ...j,
            status: 'completed',
            result,
            progress: {
              phase: 'done',
              uploadedImages: result.questions.length * 2,
              totalImages: result.questions.length * 2,
              retriedCount: result.retriedCount,
              writtenDocs: result.questions.length,
              totalDocs: result.questions.length,
              currentItem: `Imported ${result.questions.length} questions`,
              percent: 100,
            },
          }));
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Upload failed.';
          const wasCancelled =
            cancelCurrentRef.current ||
            cancelAllRef.current ||
            /cancelled/i.test(msg);

          if (wasCancelled) {
            updateJob(job.id, (j) => ({
              ...j,
              status: 'cancelled',
              errors: ['Upload cancelled by Admin.'],
            }));
          } else {
            failedInRun += 1;
            updateJob(job.id, (j) => ({
              ...j,
              status: 'failed',
              errors: [msg],
            }));
          }
        }
      }

      if (completedInRun > 0) {
        playSuccess();
        setLastFeedback({
          type: 'ok',
          text: `Background import finished: ${completedInRun} ZIP ${completedInRun === 1 ? 'bundle' : 'bundles'} (${totalQuestionsInRun} questions) live in Storage, /dpp, and /cbt-mocks${failedInRun > 0 ? ` · ${failedInRun} failed` : ''}.`,
        });
      } else if (failedInRun > 0) {
        setLastFeedback({
          type: 'err',
          text: `${failedInRun} ZIP ${failedInRun === 1 ? 'bundle' : 'bundles'} failed to upload. Check item details to retry.`,
        });
      }
    } finally {
      uploadingLoopActiveRef.current = false;
      pendingAutoUploadRef.current = false;
    }
  }, [authorized, firebaseUser?.email, updateJob]);

  const validateJobById = useCallback(
    async (jobId: string, file: File): Promise<boolean> => {
      updateJob(jobId, (j) => ({
        ...j,
        status: 'validating',
        errors: [],
        warnings: [],
      }));

      try {
        const res = await inspectQuestionBankZipFile(file);
        if (!res.ok) {
          updateJob(jobId, (j) => ({
            ...j,
            status: 'failed',
            handle: null,
            errors: res.errors,
            warnings: res.warnings,
          }));
          return false;
        }

        const previews = await buildSamplePreviews(res.handle);
        updateJob(jobId, (j) => {
          revokeJobPreviews(j);
          return {
            ...j,
            status: 'ready',
            handle: res.handle,
            samplePreviews: previews,
            errors: [],
            warnings: res.handle.warnings,
          };
        });
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to inspect ZIP bundle.';
        updateJob(jobId, (j) => ({
          ...j,
          status: 'failed',
          handle: null,
          errors: [msg],
        }));
        return false;
      }
    },
    [updateJob]
  );

  const enqueueZipFiles = useCallback(
    async (files: FileList | File[], options?: EnqueueOptions): Promise<number> => {
      if (!authorized) return 0;
      const list = Array.from(files || []).filter(Boolean);
      if (list.length === 0) return 0;

      setLastFeedback(null);
      setBannerDismissed(false);

      const newJobs: ZipImportJob[] = [];
      let skippedDuplicates = 0;

      for (const file of list) {
        const currentSnapshot = [...jobsRef.current, ...newJobs];
        if (isDuplicateZipFile(currentSnapshot, file)) {
          skippedDuplicates += 1;
          continue;
        }
        const id = `zipjob-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
        newJobs.push({
          id,
          file,
          fileName: file.name,
          fileSizeBytes: file.size,
          addedAt: Date.now(),
          status: 'queued',
          handle: null,
          samplePreviews: [],
          errors: [],
          warnings: [],
          progress: null,
          result: null,
        });
      }

      if (newJobs.length === 0) {
        if (skippedDuplicates > 0) {
          setLastFeedback({
            type: 'err',
            text: `${skippedDuplicates} duplicate ZIP ${skippedDuplicates === 1 ? 'file was' : 'files were'} already in the queue.`,
          });
        }
        return 0;
      }

      setJobs((prev) => {
        const next = [...prev, ...newJobs];
        jobsRef.current = next;
        return next;
      });

      if (options?.autoUpload) {
        pendingAutoUploadRef.current = true;
      }

      // Validate all queued ZIPs cleanly in sequence so the UI stays snappy even with 20+ ZIPs
      void (async () => {
        let readyCount = 0;
        for (const job of newJobs) {
          // Skip if user already removed this job while earlier ones were validating
          if (!jobsRef.current.some((j) => j.id === job.id)) continue;
          const ok = await validateJobById(job.id, job.file);
          if (ok) {
            readyCount += 1;
            if (options?.autoUpload) {
              void runUploadLoop();
            }
          }
        }
        if (readyCount > 0 && !options?.autoUpload) {
          playSuccess();
        }
      })();

      return newJobs.length;
    },
    [authorized, runUploadLoop, validateJobById]
  );

  const startBatchUpload = useCallback(() => {
    if (!authorized) return;
    pendingAutoUploadRef.current = true;
    cancelAllRef.current = false;
    setBannerDismissed(false);
    void runUploadLoop();
  }, [authorized, runUploadLoop]);

  const uploadSingleJob = useCallback(
    (id: string) => {
      if (!authorized) return;
      const target = jobsRef.current.find((j) => j.id === id);
      if (!target || target.status !== 'ready') return;
      if (!singleTargetQueueRef.current.includes(id)) {
        singleTargetQueueRef.current.push(id);
      }
      cancelAllRef.current = false;
      setBannerDismissed(false);
      void runUploadLoop();
    },
    [authorized, runUploadLoop]
  );

  const retryJob = useCallback(
    async (id: string) => {
      const target = jobsRef.current.find((j) => j.id === id);
      if (!target) return;
      if (target.handle) {
        updateJob(id, (j) => ({
          ...j,
          status: 'ready',
          errors: [],
          progress: null,
        }));
      } else {
        await validateJobById(id, target.file);
      }
    },
    [updateJob, validateJobById]
  );

  const cancelCurrentUpload = useCallback(() => {
    cancelCurrentRef.current = true;
  }, []);

  const cancelAllUploads = useCallback(() => {
    cancelCurrentRef.current = true;
    cancelAllRef.current = true;
    pendingAutoUploadRef.current = false;
    singleTargetQueueRef.current = [];
  }, []);

  const removeJob = useCallback((id: string) => {
    setJobs((prev) => {
      const target = prev.find((j) => j.id === id);
      if (!target || target.status === 'uploading') return prev;
      revokeJobPreviews(target);
      const next = prev.filter((j) => j.id !== id);
      jobsRef.current = next;
      return next;
    });
  }, []);

  const clearCompletedJobs = useCallback(() => {
    setJobs((prev) => {
      const next: ZipImportJob[] = [];
      for (const job of prev) {
        if (job.status === 'completed' || job.status === 'cancelled') {
          revokeJobPreviews(job);
        } else {
          next.push(job);
        }
      }
      jobsRef.current = next;
      return next;
    });
  }, []);

  const clearAllJobs = useCallback(() => {
    setJobs((prev) => {
      const next: ZipImportJob[] = [];
      for (const job of prev) {
        if (job.status === 'uploading') {
          next.push(job);
        } else {
          revokeJobPreviews(job);
        }
      }
      jobsRef.current = next;
      return next;
    });
  }, []);

  const summary = useMemo(
    () =>
      summarizeZipImportQueue(
        jobs.map((j) => ({
          id: j.id,
          fileName: j.fileName,
          fileSizeBytes: j.fileSizeBytes,
          status: j.status,
          progressPercent: j.progress?.percent ?? 0,
          totalQuestions: j.handle?.summary.totalQuestions ?? j.result?.questions.length ?? 0,
        }))
      ),
    [jobs]
  );

  const value = useMemo<QuestionBankImportContextValue>(
    () => ({
      jobs,
      summary,
      bannerDismissed,
      setBannerDismissed,
      lastFeedback,
      clearFeedback: () => setLastFeedback(null),
      enqueueZipFiles,
      startBatchUpload,
      uploadSingleJob,
      retryJob,
      cancelCurrentUpload,
      cancelAllUploads,
      removeJob,
      clearCompletedJobs,
      clearAllJobs,
    }),
    [
      jobs,
      summary,
      bannerDismissed,
      lastFeedback,
      enqueueZipFiles,
      startBatchUpload,
      uploadSingleJob,
      retryJob,
      cancelCurrentUpload,
      cancelAllUploads,
      removeJob,
      clearCompletedJobs,
      clearAllJobs,
    ]
  );

  return (
    <QuestionBankImportContext.Provider value={value}>
      {children}
    </QuestionBankImportContext.Provider>
  );
}

export function useQuestionBankImport(): QuestionBankImportContextValue {
  const ctx = useContext(QuestionBankImportContext);
  if (!ctx) {
    throw new Error('useQuestionBankImport must be used inside QuestionBankImportProvider');
  }
  return ctx;
}
