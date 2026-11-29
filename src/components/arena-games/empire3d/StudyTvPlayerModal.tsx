import { useEffect, useRef, useState } from 'react';
import { BookOpen, Pause, Play, RotateCcw, Tv, Volume2, VolumeX, X } from 'lucide-react';

export interface StudyLessonVideo {
  id: string;
  subject: 'Physics' | 'Chemistry' | 'Mathematics';
  chapter: string;
  title: string;
  durationSec: number;
  formula: string;
  keyPoints: string[];
  accentHex: string;
  youtubeEmbedId?: string;
}

const STUDY_TV_LESSONS: StudyLessonVideo[] = [
  {
    id: 'vid-gauss',
    subject: 'Physics',
    chapter: 'Electrostatics & Gauss Law',
    title: 'Gauss Law, Electric Flux & Symmetric Shells',
    durationSec: 180,
    formula: 'Φ = ∮ E · dA = q_enclosed / ε₀',
    keyPoints: [
      'Total flux depends solely on the enclosed charge inside the closed Gaussian surface.',
      'For a charge +q at the center of a cube, flux through each face is q / (6ε₀).',
      'Inside a conducting hollow sphere, E = 0 while potential V = kQ/R stays constant.',
    ],
    accentHex: '#22D3EE',
  },
  {
    id: 'vid-kinetics',
    subject: 'Chemistry',
    chapter: 'Chemical Kinetics & Electrochemistry',
    title: 'First-Order Half-Life & Nernst Equation Shortcuts',
    durationSec: 210,
    formula: 't₁/₂ = 0.693 / k   |   E = E° − (0.0591 / n) log Q',
    keyPoints: [
      'First-order reaction half-life is strictly independent of initial reactant concentration [A]₀.',
      'Time for 99.9% completion is approximately 10 × t₁/₂ (high-yield JEE Main trap).',
      'At chemical equilibrium, E_cell = 0 so E° = (0.0591 / n) log K_c at 298 K.',
    ],
    accentHex: '#F97316',
  },
  {
    id: 'vid-calculus',
    subject: 'Mathematics',
    chapter: 'Definite Integrals',
    title: 'King’s Property & Symmetry Tricks for JEE Main',
    durationSec: 195,
    formula: '∫ₐᵇ f(x) dx = ∫ₐᵇ f(a + b − x) dx',
    keyPoints: [
      'Always test King’s Property first on trigonometric ratios over [0, π/2].',
      'Add original integral I and transformed integral I to cancel stubborn denominators -> 2I = (b − a).',
      'Check even/odd symmetry on [−a, a] before attempting substitution.',
    ],
    accentHex: '#C6FF00',
  },
];

interface StudyTvPlayerModalProps {
  onClose: () => void;
  availableMaterialTitle?: string;
  onCompleteLessonReward?: (coins: number) => void;
}

/**
 * Interactive In-Game Study TV Video Lesson Player.
 * Features an offline-capable interactive chalkboard video player canvas with live playback controls,
 * timeline scrubber, animated diagram rendering, and curriculum chapter takeaways.
 */
export function StudyTvPlayerModal({
  onClose,
  availableMaterialTitle,
  onCompleteLessonReward,
}: StudyTvPlayerModalProps) {
  const [lessonIdx, setLessonIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [rewardedIds, setRewardedIds] = useState<string[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const lesson = STUDY_TV_LESSONS[lessonIdx];

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setElapsed((prev) => {
        if (prev + 1 >= lesson.durationSec) {
          setPlaying(false);
          if (!rewardedIds.includes(lesson.id)) {
            setRewardedIds((r) => [...r, lesson.id]);
            onCompleteLessonReward?.(45);
          }
          return lesson.durationSec;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [playing, lesson.id, lesson.durationSec, rewardedIds, onCompleteLessonReward]);

  // Animated interactive educational video chalkboard renderer (works 100% offline!)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;
    const draw = () => {
      const w = canvas.width;
      const h = canvas.height;
      if (playing) phase += 0.03;

      ctx.fillStyle = '#071124';
      ctx.fillRect(0, 0, w, h);

      // Subtle chalkboard grid
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Subject-specific live scientific wave / field visual
      ctx.save();
      ctx.strokeStyle = lesson.accentHex;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      for (let x = 28; x <= w - 28; x += 6) {
        const t = (x - 28) / (w - 56);
        const y =
          lesson.subject === 'Physics'
            ? h * 0.62 + Math.sin(t * Math.PI * 4 + phase) * 26 * Math.exp(-Math.abs(t - 0.5) * 1.4)
            : lesson.subject === 'Chemistry'
              ? h * 0.72 - Math.exp(-t * 2.8) * 76 * (0.92 + 0.08 * Math.sin(phase))
              : h * 0.68 - Math.sin(t * Math.PI) * 72 * (0.9 + 0.1 * Math.cos(phase));
        if (x === 28) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      ctx.restore();

      // Header tag & live formula banner
      ctx.fillStyle = lesson.accentHex;
      ctx.font = '700 13px monospace';
      ctx.fillText(`${lesson.subject.toUpperCase()} VIDEO LESSON · ${lesson.chapter.toUpperCase()}`, 24, 30);

      ctx.fillStyle = '#F8FAFC';
      ctx.font = '800 22px system-ui, sans-serif';
      ctx.fillText(lesson.formula, 24, 68);

      // Active highlighted step caption synced to playback
      const pointIdx = Math.min(
        lesson.keyPoints.length - 1,
        Math.floor((elapsed / Math.max(1, lesson.durationSec)) * lesson.keyPoints.length)
      );
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.fillRect(18, h - 54, w - 36, 40);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
      ctx.strokeRect(18, h - 54, w - 36, 40);
      ctx.fillStyle = '#E2E8F0';
      ctx.font = '600 12px system-ui, sans-serif';
      ctx.fillText(`Step ${pointIdx + 1}: ${lesson.keyPoints[pointIdx]}`, 28, h - 30, w - 56);

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [lesson, playing, elapsed]);

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div
      data-testid="study-tv-modal"
      className="fixed inset-0 z-[70] bg-[#050811]/92 flex items-center justify-center p-3 sm:p-5"
    >
      <div className="w-full max-w-3xl max-h-[92dvh] overflow-y-auto rounded-2xl bg-[#0F172A] border border-[#22D3EE]/45 shadow-2xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Tv className="w-5 h-5 text-[#22D3EE] shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display font-bold text-base sm:text-lg text-white truncate">
                PrepsKM Study TV — Interactive Video Player
              </h3>
              <p className="text-[11px] text-slate-400 truncate">
                Works online &amp; offline · Watch lessons inside your 3D Empire to earn +45 Coins
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Study TV"
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Channel Selector */}
        <div className="flex flex-wrap gap-2">
          {STUDY_TV_LESSONS.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setLessonIdx(idx);
                setElapsed(0);
                setPlaying(true);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                idx === lessonIdx
                  ? 'bg-[#22D3EE] text-slate-950'
                  : 'bg-[#0B1120] border border-white/10 text-slate-300 hover:border-[#22D3EE]/50'
              }`}
            >
              CH {idx + 1}: {item.subject}
            </button>
          ))}
        </div>

        {/* Interactive Video Viewport */}
        <div className="rounded-xl overflow-hidden border border-white/15 bg-[#071124]">
          <canvas ref={canvasRef} width={680} height={240} className="w-full h-44 sm:h-56 block" />

          {/* Video Transport Controls */}
          <div className="px-3 py-2.5 bg-[#091022] border-t border-white/10 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setPlaying((p) => !p)}
              aria-label={playing ? 'Pause lesson' : 'Play lesson'}
              className="h-9 px-3 rounded-lg bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              {playing ? 'Pause' : 'Play'}
            </button>
            <button
              type="button"
              onClick={() => {
                setElapsed(0);
                setPlaying(true);
              }}
              aria-label="Restart lesson"
              className="h-9 w-9 rounded-lg bg-slate-800 text-slate-200 inline-flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              aria-label="Lesson timeline"
              min={0}
              max={lesson.durationSec}
              value={elapsed}
              onChange={(e) => setElapsed(Number(e.target.value))}
              className="flex-1 accent-[#22D3EE] cursor-pointer"
            />
            <span className="font-mono text-xs text-slate-300 tabular-nums">
              {formatTime(elapsed)} / {formatTime(lesson.durationSec)}
            </span>
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Unmute video' : 'Mute video'}
              className="h-9 w-9 rounded-lg bg-slate-800 text-slate-200 inline-flex items-center justify-center cursor-pointer"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Key Takeaways + Claim Quick Revision Coin */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {lesson.keyPoints.map((pt, i) => (
            <div key={i} className="p-3 rounded-xl bg-[#0B1120] border border-white/10 text-xs text-slate-300 leading-snug">
              <span className="font-mono font-bold text-[#22D3EE] mr-1">0{i + 1}.</span>
              {pt}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-1.5 text-xs text-slate-400">
            <BookOpen className="w-3.5 h-3.5 text-[#22D3EE]" />
            <span>{availableMaterialTitle ? `Synced Note: ${availableMaterialTitle}` : 'Offline NCERT Formula Deck Ready'}</span>
          </div>
          <div className="flex items-center gap-2">
            {!rewardedIds.includes(lesson.id) && (
              <button
                type="button"
                onClick={() => {
                  setRewardedIds((r) => [...r, lesson.id]);
                  onCompleteLessonReward?.(45);
                }}
                className="px-3.5 py-2 rounded-xl bg-[#C6FF00] text-slate-950 text-xs font-black cursor-pointer"
              >
                Complete Lesson (+45 Coins)
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl bg-slate-800 text-slate-200 text-xs font-bold cursor-pointer"
            >
              Back to 3D World
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
