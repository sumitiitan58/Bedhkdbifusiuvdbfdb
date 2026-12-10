import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  FileArchive,
  Layers,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { ReusableCard } from '../ReusableCard';
import { ReusableButton } from '../ReusableButton';
import { useAuth } from '../../context/AuthContext';
import { isAuthorizedAdminEmail } from '../../utils/cohortSync';
import {
  createSampleV2BundleZipBlob,
  deleteStoredQuestionBank,
  fetchStoredQuestionBanksAndQuestions,
  importValidatedQuestionBankBundle,
  inspectQuestionBankZipFile,
  QUESTION_BANKS_UPDATED_EVENT,
  type BundleUploadProgress,
  type ParsedZipBundleHandle,
} from '../../services/questionBankService';
import type {
  Difficulty,
  QuestionType,
  StoredQuestionBankMeta,
} from '../../utils/questionBankBundle';
import { playClick, playSuccess } from '../../utils/soundEffects';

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

interface SampleCropPreview {
  id: string;
  type: QuestionType;
  topic: string;
  difficulty: Difficulty;
  qUrl: string;
  solUrl: string;
}

export function QuestionBankZipImporterPanel() {
  const { firebaseUser, isAdmin } = useAuth();
  const authorized = isAdmin && isAuthorizedAdminEmail(firebaseUser?.email);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cancelRef = useRef(false);

  const [dragActive, setDragActive] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [parsedHandle, setParsedHandle] = useState<ParsedZipBundleHandle | null>(null);
  const [samplePreviews, setSamplePreviews] = useState<SampleCropPreview[]>([]);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [validationWarnings, setValidationWarnings] = useState<string[]>([]);

  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<BundleUploadProgress | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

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

  // Revoke object URLs when sample previews change or unmount
  useEffect(() => {
    return () => {
      samplePreviews.forEach((p) => {
        if (p.qUrl.startsWith('blob:')) URL.revokeObjectURL(p.qUrl);
        if (p.solUrl.startsWith('blob:')) URL.revokeObjectURL(p.solUrl);
      });
    };
  }, [samplePreviews]);

  const handleZipFile = async (file: File | null) => {
    if (!file) return;
    setToast(null);
    setValidationErrors([]);
    setValidationWarnings([]);
    setParsedHandle(null);
    setSamplePreviews([]);
    setProgress(null);
    setInspecting(true);

    try {
      const res = await inspectQuestionBankZipFile(file);
      if (!res.ok) {
        setValidationErrors(res.errors);
        setValidationWarnings(res.warnings);
        setToast({
          type: 'err',
          text: res.errors[0] || 'ZIP bundle validation failed.',
        });
        return;
      }

      setParsedHandle(res.handle);
      setValidationWarnings(res.handle.warnings);

      // Generate visual thumbnail previews for first 2 questions
      const previews: SampleCropPreview[] = [];
      for (const q of res.handle.bundle.questions.slice(0, 2)) {
        const qPath = res.handle.resolvedImagePaths.get(q.questionImage) || q.questionImage;
        const solPath = res.handle.resolvedImagePaths.get(q.solutionImage) || q.solutionImage;
        const qFile = res.handle.zip.file(qPath);
        const solFile = res.handle.zip.file(solPath);
        if (qFile && solFile) {
          const [qBlob, solBlob] = await Promise.all([qFile.async('blob'), solFile.async('blob')]);
          previews.push({
            id: q.id,
            type: q.type,
            topic: q.topic,
            difficulty: q.difficulty,
            qUrl: URL.createObjectURL(qBlob),
            solUrl: URL.createObjectURL(solBlob),
          });
        }
      }
      setSamplePreviews(previews);
      playSuccess();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to inspect ZIP bundle.';
      setValidationErrors([msg]);
      setToast({ type: 'err', text: msg });
    } finally {
      setInspecting(false);
    }
  };

  const handleStartUpload = async () => {
    if (!parsedHandle || !authorized) return;
    playClick();
    cancelRef.current = false;
    setUploading(true);
    setToast(null);

    try {
      const result = await importValidatedQuestionBankBundle({
        handle: parsedHandle,
        uploadedBy: firebaseUser?.email || 'admin@prepskm.in',
        onProgress: (p) => setProgress(p),
        shouldCancel: () => cancelRef.current,
      });

      playSuccess();
      setToast({
        type: 'ok',
        text: `Imported "${result.bankMeta.chapter}" (${result.questions.length} questions) to Storage & Question Bank${result.retriedCount > 0 ? ` (${result.retriedCount} retries recovered)` : ''}. Available immediately in /dpp and /cbt-mocks!`,
      });
      setParsedHandle(null);
      setSamplePreviews([]);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await refreshBanks();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      setToast({ type: 'err', text: msg });
    } finally {
      setUploading(false);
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
      setToast({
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
      setToast({
        type: 'ok',
        text: `Removed Question Bank "${bank.chapter}" (${bank.totalQuestions} questions).`,
      });
      await refreshBanks();
    } catch (err) {
      setToast({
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

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <ReusableCard className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Universal Question Bank Bundle · v1.0 & v2.0
            </p>
            <h2 className="font-display text-2xl font-extrabold text-[#0F214D] dark:text-white mt-0.5">
              Question Bank ZIP Bundle Importer
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              Import a standardized <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-xs">.zip</code> containing <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-xs">questions.json</code> and <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-xs">images/*.webp</code> once — automatically powers Question Storage, Custom DPP Builder (<code className="text-xs">/dpp</code>), and NTA CBT Mocks (<code className="text-xs">/cbt-mocks</code>).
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
        {toast && (
          <div
            role="status"
            className={`rounded-xl px-4 py-3 text-sm font-medium flex items-start gap-2.5 border ${
              toast.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
            }`}
          >
            {toast.type === 'ok' ? (
              <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            ) : (
              <XCircle className="w-5 h-5 shrink-0 mt-0.5" />
            )}
            <span>{toast.text}</span>
          </div>
        )}

        {/* Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            const dropped = e.dataTransfer.files?.[0] ?? null;
            void handleZipFile(dropped);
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
            className="hidden"
            onChange={(e) => void handleZipFile(e.target.files?.[0] ?? null)}
          />
          <FileArchive className="w-10 h-10 text-indigo-600 dark:text-indigo-400 mx-auto mb-3" />
          <h3 className="font-display text-base font-bold text-[#0F214D] dark:text-white">
            Drop your Question Bank <span className="text-indigo-600 dark:text-indigo-400">.zip</span> bundle here
          </h3>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-xl mx-auto">
            Supports SCQ, MCQ (Multi-Correct with partial marking), NUMERICAL (with optional tolerance range), and Assertion–Reason (AR). Backward-compatible with v1.0 bundles.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
            <ReusableButton
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={inspecting || uploading}
            >
              {inspecting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              {inspecting ? 'Validating ZIP & Images...' : 'Select .zip Bundle'}
            </ReusableButton>
          </div>
        </div>

        {/* Validation Errors */}
        {validationErrors.length > 0 && (
          <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-4 space-y-2">
            <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 font-bold text-sm">
              <AlertTriangle className="w-4 h-4" />
              Validation Failed ({validationErrors.length} {validationErrors.length === 1 ? 'issue' : 'issues'})
            </div>
            <ul className="list-disc pl-5 space-y-1 text-xs sm:text-sm text-rose-700 dark:text-rose-300">
              {validationErrors.map((err, idx) => (
                <li key={idx}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Validation Warnings */}
        {validationWarnings.length > 0 && (
          <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-800 dark:text-amber-200 space-y-1">
            {validationWarnings.map((w, idx) => (
              <p key={idx}>• {w}</p>
            ))}
          </div>
        )}

        {/* Validated Summary Preview */}
        {parsedHandle && (
          <div className="rounded-2xl border border-indigo-200 dark:border-indigo-800/70 bg-white dark:bg-[#0D1323] p-5 space-y-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-md text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                    Validated · Ready to Upload
                  </span>
                  <span className="px-2.5 py-0.5 rounded-md text-xs font-mono font-bold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                    Schema v{parsedHandle.summary.schemaVersion}
                    {parsedHandle.summary.wasLegacyV1 ? ' (v1.0 defaults applied)' : ''}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {(parsedHandle.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB
                  </span>
                </div>
                <h3 className="font-display text-xl font-extrabold text-[#0F214D] dark:text-white mt-1.5">
                  {parsedHandle.summary.subject} — {parsedHandle.summary.chapter}
                </h3>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                  Exam: <strong className="text-slate-800 dark:text-slate-200">{parsedHandle.summary.exam}</strong> · Targets:{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {parsedHandle.summary.targets.join(', ')}
                  </strong>{' '}
                  · {parsedHandle.summary.chapters.length} {parsedHandle.summary.chapters.length === 1 ? 'chapter' : 'chapters'} · {parsedHandle.summary.topics.length} topics
                </p>
                {parsedHandle.summary.chapters.length > 1 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {parsedHandle.summary.chapters.map((ch) => (
                      <span
                        key={ch}
                        className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/20"
                      >
                        {ch}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2.5">
                {uploading ? (
                  <ReusableButton
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      cancelRef.current = true;
                    }}
                  >
                    Cancel Upload
                  </ReusableButton>
                ) : (
                  <>
                    <ReusableButton
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setParsedHandle(null);
                        setSamplePreviews([]);
                        if (fileInputRef.current) fileInputRef.current.value = '';
                      }}
                    >
                      Clear
                    </ReusableButton>
                    <ReusableButton size="sm" onClick={handleStartUpload}>
                      <Upload className="w-4 h-4" />
                      Upload {parsedHandle.summary.totalQuestions} Questions ({parsedHandle.summary.totalQuestions * 2} WebPs)
                    </ReusableButton>
                  </>
                )}
              </div>
            </div>

            {/* Breakdown Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-4 border border-slate-200/80 dark:border-slate-800">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Total Questions
                </p>
                <p className="font-display text-3xl font-extrabold text-[#0F214D] dark:text-white mt-1">
                  {parsedHandle.summary.totalQuestions}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {parsedHandle.summary.totalQuestions * 2} verified image crops (batch concurrency = 10)
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-4 border border-slate-200/80 dark:border-slate-800 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Breakdown by Question Type
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(['SCQ', 'MCQ', 'NUMERICAL', 'AR'] as QuestionType[]).map((t) => (
                    <div
                      key={t}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-bold flex items-center justify-between ${TYPE_META[t].color}`}
                    >
                      <span>{t}</span>
                      <span>{parsedHandle.summary.typeCounts[t]}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/70 p-4 border border-slate-200/80 dark:border-slate-800 space-y-2">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Breakdown by Difficulty
                </p>
                <div className="flex flex-wrap gap-2">
                  {(['EASY', 'MEDIUM', 'HARD'] as Difficulty[]).map((d) => (
                    <div
                      key={d}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 ${DIFF_META[d].color}`}
                    >
                      <span>{DIFF_META[d].label}</span>
                      <span>{parsedHandle.summary.difficultyCounts[d]}</span>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  Target path: <code className="font-mono">banks/{parsedHandle.summary.subject.toLowerCase().replace(/[^a-z0-9]+/g, '-')}/...</code>
                </p>
              </div>
            </div>

            {/* Live Upload Progress Bar */}
            {progress && (
              <div className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-indigo-950/30 p-4 space-y-2">
                <div className="flex items-center justify-between text-xs sm:text-sm font-bold text-[#0F214D] dark:text-white">
                  <span className="flex items-center gap-2">
                    {progress.phase !== 'done' && <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />}
                    {progress.phase === 'uploading-images'
                      ? `Uploading WebP Crops (${progress.uploadedImages}/${progress.totalImages})`
                      : progress.phase === 'writing-database'
                        ? `Writing Question Bank Documents (${progress.writtenDocs}/${progress.totalDocs})`
                        : 'Import Complete'}
                  </span>
                  <span>{progress.percent}%</span>
                </div>
                <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-indigo-600 dark:bg-indigo-400 transition-all duration-200"
                    style={{ width: `${progress.percent}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span className="truncate">{progress.currentItem}</span>
                  {progress.retriedCount > 0 && (
                    <span>Transient retries recovered: {progress.retriedCount}</span>
                  )}
                </div>
              </div>
            )}

            {/* Visual Sample Crops Preview */}
            {samplePreviews.length > 0 && (
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Verified Crop Preview (First {samplePreviews.length} Questions)
                </p>
                <div className="space-y-3">
                  {samplePreviews.map((sp) => (
                    <div
                      key={sp.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 bg-slate-50/70 dark:bg-slate-900/50 space-y-2"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                        <span className="font-mono text-indigo-600 dark:text-indigo-400">{sp.id}</span>
                        <span className={`px-2 py-0.5 rounded border ${TYPE_META[sp.type].color}`}>{sp.type}</span>
                        <span className={`px-2 py-0.5 rounded ${DIFF_META[sp.difficulty].color}`}>{sp.difficulty}</span>
                        <span className="text-slate-600 dark:text-slate-300">{sp.topic}</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white p-2">
                          <p className="text-[11px] font-bold text-slate-500 mb-1">Question (_q.webp)</p>
                          <img src={sp.qUrl} alt={`${sp.id} question preview`} className="w-full max-h-44 object-contain" />
                        </div>
                        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white p-2">
                          <p className="text-[11px] font-bold text-emerald-700 mb-1">Solution (_sol.webp)</p>
                          <img src={sp.solUrl} alt={`${sp.id} solution preview`} className="w-full max-h-44 object-contain" />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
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
            No question banks stored yet. Upload a .zip bundle above to populate Storage, /dpp, and /cbt-mocks.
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
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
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
