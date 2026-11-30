import { useCallback, useState } from 'react';
import { Award, Check, Copy, Download, Share2, X } from 'lucide-react';
import type { TestAttemptRecord } from '../../types';
import { ReusableButton } from '../ReusableButton';

interface ShareableRankCardModalProps {
  open: boolean;
  onClose: () => void;
  attempt: TestAttemptRecord;
  predictedPercentile: number;
  examCategory: string;
}

export function ShareableRankCardModal({
  open,
  onClose,
  attempt,
  predictedPercentile,
  examCategory,
}: ShareableRankCardModalProps) {
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const totalQuestions = Math.max(
    1,
    attempt.correctCount + attempt.incorrectCount + attempt.unattemptedCount
  );
  const attemptedCount = attempt.correctCount + attempt.incorrectCount;
  const skippedPercent = Math.round((attempt.unattemptedCount / totalQuestions) * 100);

  const shareText = [
    `PREPSKM.IN Official CBT Scorecard`,
    `${attempt.testTitle} (${examCategory})`,
    `Score: ${attempt.score}/${attempt.maxScore} | Predicted: ${predictedPercentile}%ile`,
    `Accuracy: ${attempt.accuracyPercent}% | Exam IQ: ${attempt.iqScore}/150 | Attempted: ${attemptedCount}/${totalQuestions}`,
    `Practice free NTA-pattern mocks at https://prepskm.in`,
  ].join('\n');

  const handleCopyText = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback ignored safely
    }
  }, [shareText]);

  const handleDownloadPng = useCallback(() => {
    setDownloading(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 600;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Deep Obsidian gradient background
      const grad = ctx.createLinearGradient(0, 0, 1080, 600);
      grad.addColorStop(0, '#060A14');
      grad.addColorStop(0.55, '#0B162C');
      grad.addColorStop(1, '#0F2246');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1080, 600);

      // Subtle border frame
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = 2;
      ctx.strokeRect(24, 24, 1032, 552);

      // Brand header
      ctx.fillStyle = '#FF7A00';
      ctx.font = 'bold 20px Inter, system-ui, sans-serif';
      ctx.fillText('PREPSKM.IN  •  GLOBAL EXAM ENGINE', 58, 78);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '600 18px Inter, system-ui, sans-serif';
      ctx.fillText(examCategory.toUpperCase(), 58, 112);

      // Test Title
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 36px Inter, system-ui, sans-serif';
      const title =
        attempt.testTitle.length > 42 ? `${attempt.testTitle.slice(0, 42)}...` : attempt.testTitle;
      ctx.fillText(title, 58, 166);

      // Hero Score & Percentile blocks
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(58, 210, 460, 185);
      ctx.strokeStyle = 'rgba(37, 99, 235, 0.5)';
      ctx.strokeRect(58, 210, 460, 185);

      ctx.fillStyle = '#94A3B8';
      ctx.font = 'bold 16px Inter, system-ui, sans-serif';
      ctx.fillText('OVERALL SCORE', 88, 250);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 68px monospace';
      ctx.fillText(`${attempt.score} / ${attempt.maxScore}`, 88, 330);
      ctx.fillStyle = '#38BDF8';
      ctx.font = '600 18px Inter, system-ui, sans-serif';
      ctx.fillText(`Exam IQ: ${attempt.iqScore}/150`, 88, 370);

      ctx.fillStyle = 'rgba(37, 99, 235, 0.22)';
      ctx.fillRect(550, 210, 472, 185);
      ctx.strokeStyle = 'rgba(0, 212, 255, 0.45)';
      ctx.strokeRect(550, 210, 472, 185);

      ctx.fillStyle = '#7DD3FC';
      ctx.font = 'bold 16px Inter, system-ui, sans-serif';
      ctx.fillText('PREDICTED PERCENTILE', 580, 250);
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 68px monospace';
      ctx.fillText(`${predictedPercentile}%ile`, 580, 330);
      ctx.fillStyle = '#CBD5E1';
      ctx.font = '600 18px Inter, system-ui, sans-serif';
      ctx.fillText(`Accuracy: ${attempt.accuracyPercent}%  •  ${attempt.correctCount}✓ ${attempt.incorrectCount}✗`, 580, 370);

      // Bottom Metrics Row
      const metrics = [
        { label: 'ATTEMPTED', value: `${attemptedCount}/${totalQuestions}` },
        { label: 'SKIPPED', value: `${attempt.unattemptedCount} (${skippedPercent}%)` },
        { label: 'ACCURACY', value: `${attempt.accuracyPercent}%` },
        { label: 'DATE', value: new Date(attempt.submittedAtIso).toLocaleDateString('en-IN') },
      ];
      metrics.forEach((m, idx) => {
        const x = 58 + idx * 246;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
        ctx.fillRect(x, 428, 226, 84);
        ctx.fillStyle = '#94A3B8';
        ctx.font = 'bold 13px Inter, system-ui, sans-serif';
        ctx.fillText(m.label, x + 18, 456);
        ctx.fillStyle = '#F8FAFC';
        ctx.font = 'bold 22px monospace';
        ctx.fillText(m.value, x + 18, 492);
      });

      // Footer
      ctx.fillStyle = '#64748B';
      ctx.font = '600 16px Inter, system-ui, sans-serif';
      ctx.fillText('100% Free Forever  •  prepskm.in', 58, 552);

      const link = document.createElement('a');
      link.download = `prepskm-rank-card-${attempt.score}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    } finally {
      setDownloading(false);
    }
  }, [attempt, attemptedCount, examCategory, predictedPercentile, skippedPercent, totalQuestions]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[90] bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Shareable Rank Card"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-700/80 bg-[#0B1120] text-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-[#00D4FF]" />
            <h3 className="font-display text-base font-bold text-white">
              1-Click Shareable Rank Card
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close shareable rank card"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Live Card Preview */}
        <div className="p-5 sm:p-6 space-y-5">
          <div className="rounded-2xl border border-sky-500/30 bg-gradient-to-br from-[#060A14] via-[#0B162C] to-[#0F2246] p-6 space-y-5 shadow-inner">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-widest text-[#FF7A00]">
                PREPSKM.IN · GLOBAL EXAM ENGINE
              </span>
              <span className="text-xs font-mono text-sky-300">{examCategory}</span>
            </div>

            <div>
              <h4 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                {attempt.testTitle}
              </h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 tabular-nums">
              <div className="rounded-xl bg-slate-900/80 border border-blue-500/30 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Overall Score
                </p>
                <p className="mt-1 font-mono text-3xl sm:text-4xl font-extrabold text-white">
                  {attempt.score}{' '}
                  <span className="text-lg font-semibold text-slate-400">/ {attempt.maxScore}</span>
                </p>
                <p className="mt-1 text-xs font-semibold text-sky-300">
                  Exam IQ {attempt.iqScore}/150
                </p>
              </div>

              <div className="rounded-xl bg-blue-600/20 border border-sky-400/30 p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-sky-200">
                  Predicted Percentile
                </p>
                <p className="mt-1 font-mono text-3xl sm:text-4xl font-extrabold text-white">
                  {predictedPercentile}
                  <span className="text-xl text-sky-300">%ile</span>
                </p>
                <p className="mt-1 text-xs text-slate-200">
                  {attempt.accuracyPercent}% Accuracy · {attempt.correctCount}✓ {attempt.incorrectCount}✗
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/10 text-xs text-slate-300 tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#FF7A00]" />
                Attempted {attemptedCount}/{totalQuestions} · Skipped {attempt.unattemptedCount} ({skippedPercent}%)
              </span>
              <span className="font-mono text-slate-400">prepskm.in</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-end gap-3">
            <ReusableButton variant="secondary" size="sm" onClick={() => void handleCopyText()}>
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied Summary' : 'Copy Scorecard'}
            </ReusableButton>
            <ReusableButton
              variant="accent"
              size="sm"
              disabled={downloading}
              onClick={handleDownloadPng}
            >
              <Download className="w-4 h-4" />
              {downloading ? 'Exporting...' : 'Download PNG Card'}
            </ReusableButton>
          </div>
        </div>
      </div>
    </div>
  );
}
