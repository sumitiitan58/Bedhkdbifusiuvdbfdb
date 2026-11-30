import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Download,
  Eye,
  FileDown,
  Headphones,
  Pause,
  Play,
  Printer,
  RotateCw,
  ShieldAlert,
  Sliders,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  FORMULA_INTUITION_CARDS,
  GLOBAL_EXAM_FORM_RADAR,
  SYLLABUS_ROI_BENCHMARKS,
} from '../../data/globalBlueprintData';
import { useLanguage } from '../../context/LanguageContext';
import { usePlatformData } from '../../context/PlatformDataContext';
import { extractMistakeEntries } from '../../utils/testAnalysisEngine';
import { playClick, playSuccess } from '../../utils/soundEffects';

type SoundTrackId = 'brown' | 'rain' | 'library' | 'lofi';

const SOUND_TRACKS: Array<{ id: SoundTrackId; label: string; desc: string }> = [
  { id: 'brown', label: 'Brown Noise', desc: 'Deep focus masking' },
  { id: 'rain', label: 'Soft Rain', desc: 'Calm study ambience' },
  { id: 'library', label: 'Library Hum', desc: 'Warm low-pass room tone' },
  { id: 'lofi', label: 'Lo-Fi Drone', desc: 'Gentle 174Hz study pad' },
];

export function WorkspaceBoostersPanel() {
  const { paperEyeCare, togglePaperEyeCare } = useLanguage();
  const { attempts, questions, resolvedMistakeIds } = usePlatformData();

  // 1. 72-Hour Pre-Exam Survival Mode
  const [survivalMode, setSurvivalMode] = useState(false);

  // 2. Web Audio Procedural Focus Sound Mixer (Zero external file failures)
  const [mixerPlaying, setMixerPlaying] = useState(false);
  const [levels, setLevels] = useState<Record<SoundTrackId, number>>({
    brown: 45,
    rain: 25,
    library: 15,
    lofi: 20,
  });
  const audioCtxRef = useRef<AudioContext | null>(null);
  const gainNodesRef = useRef<Partial<Record<SoundTrackId, GainNode>>>({});

  const stopMixer = () => {
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
      gainNodesRef.current = {};
    }
    setMixerPlaying(false);
  };

  const startMixer = () => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      const createNoiseBuffer = (type: 'brown' | 'pink' | 'white') => {
        const bufferSize = ctx.sampleRate * 2;
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const output = buffer.getChannelData(0);
        let lastOut = 0;
        for (let i = 0; i < bufferSize; i++) {
          const white = Math.random() * 2 - 1;
          if (type === 'brown') {
            output[i] = (lastOut + 0.02 * white) / 1.02;
            lastOut = output[i];
            output[i] *= 2.8;
          } else if (type === 'pink') {
            output[i] = (lastOut + 0.08 * white) / 1.08;
            lastOut = output[i];
            output[i] *= 1.4;
          } else {
            output[i] = white * 0.25;
          }
        }
        return buffer;
      };

      const wireNoise = (id: SoundTrackId, type: 'brown' | 'pink' | 'white', freq: number) => {
        const src = ctx.createBufferSource();
        src.buffer = createNoiseBuffer(type);
        src.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = freq;
        const gain = ctx.createGain();
        gain.gain.value = (levels[id] / 100) * 0.16;
        src.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        src.start();
        gainNodesRef.current[id] = gain;
      };

      wireNoise('brown', 'brown', 260);
      wireNoise('rain', 'pink', 1100);
      wireNoise('library', 'brown', 140);

      // Gentle warm 174Hz study pad
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = 174;
      const lofiGain = ctx.createGain();
      lofiGain.gain.value = (levels.lofi / 100) * 0.04;
      osc.connect(lofiGain);
      lofiGain.connect(ctx.destination);
      osc.start();
      gainNodesRef.current.lofi = lofiGain;

      setMixerPlaying(true);
    } catch {
      setMixerPlaying(false);
    }
  };

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
      }
    };
  }, []);

  const handleSliderChange = (id: SoundTrackId, val: number) => {
    setLevels((prev) => ({ ...prev, [id]: val }));
    const node = gainNodesRef.current[id];
    if (node) {
      node.gain.value = id === 'lofi' ? (val / 100) * 0.04 : (val / 100) * 0.16;
    }
  };

  // 3. Hands-Free "Walk & Revise" Audio Mode
  const [walkIdx, setWalkIdx] = useState(0);
  const [walkPlaying, setWalkPlaying] = useState(false);
  const [walkPhase, setWalkPhase] = useState<'idle' | 'prompt' | 'pause' | 'answer'>('idle');
  const [walkPauseSec, setWalkPauseSec] = useState(5);
  const walkTimerRef = useRef<number | null>(null);

  const stopWalkRevise = () => {
    if (walkTimerRef.current) window.clearTimeout(walkTimerRef.current);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setWalkPlaying(false);
    setWalkPhase('idle');
  };

  const playWalkCard = (index: number) => {
    const card = FORMULA_INTUITION_CARDS[index % FORMULA_INTUITION_CARDS.length];
    setWalkIdx(index % FORMULA_INTUITION_CARDS.length);
    setWalkPlaying(true);
    setWalkPhase('prompt');
    setWalkPauseSec(5);

    const speak = (text: string, onDone: () => void) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        walkTimerRef.current = Number(globalThis.setTimeout(onDone, 1800));
        return;
      }
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 0.98;
      utter.onend = onDone;
      utter.onerror = onDone;
      window.speechSynthesis.speak(utter);
    };

    speak(
      `${card.chapter}. Recall the formula for ${card.formulaTitle}. Think for 5 seconds.`,
      () => {
        setWalkPhase('pause');
        let sec = 5;
        const tick = () => {
          sec -= 1;
          setWalkPauseSec(sec);
          if (sec <= 0) {
            setWalkPhase('answer');
            speak(
              `Formula is ${card.formulaExpr}. Key trap to avoid: ${card.examTrap}`,
              () => {
                walkTimerRef.current = window.setTimeout(() => {
                  playWalkCard(index + 1);
                }, 1500);
              }
            );
          } else {
            walkTimerRef.current = window.setTimeout(tick, 1000);
          }
        };
        walkTimerRef.current = window.setTimeout(tick, 1000);
      }
    );
  };

  useEffect(() => () => stopWalkRevise(), []);

  // 4. Formula-to-Intuition 3-Line Flip State
  const [flippedCardIds, setFlippedCardIds] = useState<string[]>([]);
  const toggleFlip = (id: string) => {
    playClick();
    setFlippedCardIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  // 5. Pocket Formula Zine Chapter Selection
  const [selectedZineIds, setSelectedZineIds] = useState<string[]>(['fi-1', 'fi-2', 'fi-3']);
  const [exportStatus, setExportStatus] = useState<string | null>(null);

  const unresolvedMistakes = useMemo(
    () =>
      extractMistakeEntries(attempts, questions).filter(
        (m) => !resolvedMistakeIds.includes(m.questionId)
      ),
    [attempts, questions, resolvedMistakeIds]
  );

  const handlePrintPocketZine = () => {
    playSuccess();
    const chosen = FORMULA_INTUITION_CARDS.filter((c) => selectedZineIds.includes(c.id));
    if (chosen.length === 0) return;

    const zineHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Prepskm Pocket Formula Zine — Printable A4 Sheet</title>
  <style>
    body { font-family: system-ui, sans-serif; color: #0f172a; padding: 24px; max-width: 820px; margin: 0 auto; }
    h1 { font-size: 20px; margin: 0 0 4px; }
    .sub { font-size: 12px; color: #475569; margin-bottom: 18px; }
    .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
    .card { border: 1.5px dashed #334155; border-radius: 10px; padding: 12px; break-inside: avoid; }
    .tag { font-size: 10px; font-weight: 700; text-transform: uppercase; color: #2563eb; }
    .expr { font-family: monospace; font-size: 14px; font-weight: 700; background: #f1f5f9; padding: 6px 8px; border-radius: 6px; margin: 6px 0; }
    .lines { font-size: 11px; line-height: 1.45; margin: 6px 0; padding-left: 14px; }
    .trap { font-size: 11px; color: #b45309; background: #fffbeb; padding: 5px 8px; border-radius: 6px; }
  </style>
</head>
<body>
  <h1>Prepskm Pocket Formula Zine (Foldable A4 Cheat-Sheet)</h1>
  <div class="sub">Generated 100% client-side on prepskm.in — Print double-sided or Save as PDF</div>
  <div class="grid">
    ${chosen
      .map(
        (c) => `<div class="card">
      <div class="tag">${c.subject} · ${c.chapter}</div>
      <h2 style="font-size:14px;margin:4px 0;">${c.formulaTitle}</h2>
      <div class="expr">${c.formulaExpr}</div>
      <ol class="lines">${c.derivation3Lines.map((l) => `<li>${l.replace(/^\d+\.\s*/, '')}</li>`).join('')}</ol>
      <div class="trap"><strong>Trap Guard:</strong> ${c.examTrap}</div>
    </div>`
      )
      .join('')}
  </div>
</body>
</html>`;

    const blob = new Blob([zineHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'prepskm-pocket-formula-zine-a4.html';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setExportStatus('Pocket Formula Zine downloaded! Open in browser and press Ctrl+P to fold & print.');
    window.setTimeout(() => setExportStatus(null), 4000);
  };

  const handleExportAnkiNotion = (format: 'anki' | 'notion') => {
    playSuccess();
    const cards =
      unresolvedMistakes.length > 0
        ? unresolvedMistakes.map((m) => ({
            front: `[${m.subjectName} · ${m.chapterName}] ${m.question.questionText || `Question ${m.question.questionNumber}`}`,
            back: `${m.question.solutionText || `Review Q${m.question.questionNumber} (${m.testTitle}) in Prepskm Mistake Vault`}`,
          }))
        : FORMULA_INTUITION_CARDS.map((f) => ({
            front: `[${f.subject} · ${f.chapter}] ${f.formulaTitle}`,
            back: `${f.formulaExpr} — ${f.examTrap}`,
          }));

    const content =
      format === 'anki'
        ? cards.map((c) => `${c.front.replace(/\t|\n/g, ' ')}\t${c.back.replace(/\t|\n/g, ' ')}`).join('\n')
        : `# Prepskm Mistake & Formula Vault\n\n${cards
            .map((c, idx) => `### ${idx + 1}. ${c.front}\n- **Answer / Shortcut:** ${c.back}\n`)
            .join('\n')}`;

    const blob = new Blob([content], {
      type: format === 'anki' ? 'text/tab-separated-values;charset=utf-8' : 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = format === 'anki' ? 'prepskm-anki-deck.tsv' : 'prepskm-notion-mistakes.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setExportStatus(
      format === 'anki'
        ? `Exported ${cards.length} Anki-ready flashcards (.tsv — import directly into Anki)!`
        : `Exported ${cards.length} Notion Markdown study cards (.md)!`
    );
    window.setTimeout(() => setExportStatus(null), 4000);
  };

  const activeWalkCard = FORMULA_INTUITION_CARDS[walkIdx];

  return (
    <section className="space-y-6 pt-6 border-t border-slate-800/80" data-testid="workspace-10x-boosters">
      {/* Header + 72-Hour Survival Mode + Paper Eye-Care Toggles */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#00D4FF]">
            10X Daily Study Workflow &amp; Exam-Science Suite
          </p>
          <h2 className="font-display text-2xl font-bold text-white mt-0.5">
            Survival Mode, Focus Audio Mixer &amp; Pocket Formula Zine
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              playClick();
              setSurvivalMode((s) => !s);
            }}
            aria-pressed={survivalMode}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
              survivalMode
                ? 'bg-[#FF7A00] border-[#FF7A00] text-[#060A14]'
                : 'bg-[#0B1120] border-slate-700 text-slate-200 hover:border-[#FF7A00]/60'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            <span>{survivalMode ? '72-Hour Survival Mode: ON' : '72-Hour Pre-Exam Survival Mode'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              playClick();
              togglePaperEyeCare();
            }}
            aria-pressed={paperEyeCare}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
              paperEyeCare
                ? 'bg-amber-300 border-amber-400 text-slate-950'
                : 'bg-[#0B1120] border-slate-700 text-slate-200 hover:border-amber-400/50'
            }`}
          >
            <Eye className="w-4 h-4" />
            <span>{paperEyeCare ? 'Paper Eye-Care: ON' : 'Paper / E-Ink Eye-Care'}</span>
          </button>
        </div>
      </div>

      {/* 72-Hour Survival Mode Calm Essential Focus Banner */}
      {survivalMode && (
        <div className="rounded-2xl border border-[#FF7A00]/45 bg-gradient-to-br from-[#1A130C] via-[#0B1120] to-[#0B1120] p-5 space-y-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[#FF7A00] shrink-0 mt-0.5" />
            <div>
              <h3 className="font-display text-base font-bold text-white">
                72-Hour Calm Pre-Exam Survival Mode Active
              </h3>
              <p className="text-xs text-slate-300 mt-0.5">
                Zero new heavy syllabus. Focus strictly on 3 high-ROI essentials so you enter exam hall calm and sharp.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-xl bg-[#060A14]/80 border border-slate-800 space-y-1">
              <p className="font-bold text-[#00D4FF]">1. Top High-Yield Formulas</p>
              <p className="text-slate-300">
                {SYLLABUS_ROI_BENCHMARKS.slice(0, 3)
                  .map((b) => b.chapter)
                  .join(' · ')}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#060A14]/80 border border-slate-800 space-y-1">
              <p className="font-bold text-[#FF9E3D]">2. Your Active Silly Mistakes</p>
              <p className="text-slate-300">
                {unresolvedMistakes.length > 0
                  ? `${unresolvedMistakes.length} logged errors ready for 15-min revision`
                  : 'Zero pending mistakes — flip the 3-line formula cards below'}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#060A14]/80 border border-slate-800 space-y-1">
              <p className="font-bold text-emerald-400">3. 20-Min Confidence Booster</p>
              <p className="text-slate-300">
                Run Round-1 Sureshot drills only (no new tough ego-trap problems).
              </p>
            </div>
          </div>
        </div>
      )}

      {exportStatus && (
        <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-700/60 text-xs font-semibold text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{exportStatus}</span>
        </div>
      )}

      {/* Row 1: Built-In Web Audio Focus Sound Mixer + Hands-Free Walk & Revise Audio Mode */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Focus Sound Mixer */}
        <div className="rounded-2xl bg-[#0B1120] border border-slate-800 p-5 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Sliders className="w-5 h-5 text-[#00D4FF]" />
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Built-In Focus Sound Mixer
                </h3>
                <p className="text-xs text-slate-400">
                  100% browser Web Audio — zero buffering or ads
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                playClick();
                if (mixerPlaying) stopMixer();
                else startMixer();
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                mixerPlaying
                  ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-300'
                  : 'bg-[#2563EB] hover:bg-blue-500 text-white'
              }`}
            >
              {mixerPlaying ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              <span>{mixerPlaying ? 'Stop Audio' : 'Play Mix'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {SOUND_TRACKS.map((track) => (
              <div
                key={track.id}
                className="p-3 rounded-xl bg-[#060A14]/70 border border-slate-800/90 space-y-2"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-white">{track.label}</span>
                  <span className="font-mono text-[#00D4FF] tabular-nums">{levels[track.id]}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={levels[track.id]}
                  aria-label={`${track.label} volume`}
                  onChange={(e) => handleSliderChange(track.id, Number(e.target.value))}
                  className="w-full accent-[#00D4FF] cursor-pointer"
                />
                <p className="text-[11px] text-slate-400">{track.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Hands-Free Walk & Revise Audio Mode */}
        <div className="rounded-2xl bg-[#0B1120] border border-slate-800 p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Headphones className="w-5 h-5 text-[#FF7A00]" />
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Hands-Free &ldquo;Walk &amp; Revise&rdquo; Audio Mode
                </h3>
                <p className="text-xs text-slate-400">
                  Speaks prompt → 5s active recall pause → speaks shortcut
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                playClick();
                if (walkPlaying) stopWalkRevise();
                else playWalkCard(walkIdx);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                walkPlaying
                  ? 'bg-[#FF7A00] text-[#060A14]'
                  : 'bg-[#2563EB] hover:bg-blue-500 text-white'
              }`}
            >
              {walkPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{walkPlaying ? 'Stop Audio Q&A' : 'Start Audio Q&A'}</span>
            </button>
          </div>

          <div className="p-4 rounded-xl bg-[#060A14]/85 border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-bold uppercase tracking-wider text-[#00D4FF]">
                {activeWalkCard.subject} · {activeWalkCard.chapter}
              </span>
              <span className="font-mono text-amber-300">
                {walkPhase === 'pause'
                  ? `Think pause: ${walkPauseSec}s`
                  : walkPhase === 'prompt'
                    ? 'Speaking Prompt...'
                    : walkPhase === 'answer'
                      ? 'Speaking Answer...'
                      : `Card ${walkIdx + 1} / ${FORMULA_INTUITION_CARDS.length}`}
              </span>
            </div>
            <p className="font-display text-base font-bold text-white">
              {activeWalkCard.formulaTitle}
            </p>
            <p className="font-mono text-sm text-emerald-300 bg-emerald-950/40 border border-emerald-800/50 rounded-lg px-3 py-1.5">
              {walkPhase === 'pause' ? '••• Recall in your head before answer plays •••' : activeWalkCard.formulaExpr}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleExportAnkiNotion('anki')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#00D4FF]" />
                Export Anki (.tsv)
              </button>
              <button
                type="button"
                onClick={() => handleExportAnkiNotion('notion')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition-colors cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5 text-[#FF9E3D]" />
                Export Notion (.md)
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                playClick();
                setWalkIdx((i) => (i + 1) % FORMULA_INTUITION_CARDS.length);
              }}
              className="text-xs font-semibold text-[#00D4FF] hover:underline cursor-pointer"
            >
              Next Card →
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Formula-to-Intuition 3-Line Flip Cards + 1-Click Pocket Formula Zine Generator */}
      <div className="rounded-2xl bg-[#0B1120] border border-slate-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-white">
              Formula-to-Intuition 3-Line Flip Cards &amp; Pocket Formula Zine
            </h3>
            <p className="text-xs text-slate-400">
              Click any card to flip and re-derive in 20 seconds, or tick chapters to generate a 2-page foldable A4 pocket cheat-sheet.
            </p>
          </div>
          <button
            type="button"
            disabled={selectedZineIds.length === 0}
            onClick={handlePrintPocketZine}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FF7A00] hover:bg-[#F97316] disabled:opacity-50 text-[#060A14] text-xs font-bold transition-colors shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Generate Pocket Formula Zine ({selectedZineIds.length})</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {FORMULA_INTUITION_CARDS.map((card) => {
            const flipped = flippedCardIds.includes(card.id);
            const checked = selectedZineIds.includes(card.id);
            return (
              <div
                key={card.id}
                className="rounded-xl bg-[#060A14]/85 border border-slate-800 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#00D4FF] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedZineIds((prev) =>
                          prev.includes(card.id)
                            ? prev.filter((x) => x !== card.id)
                            : [...prev, card.id]
                        )
                      }
                      className="rounded accent-[#FF7A00]"
                    />
                    <span>
                      {card.subject} · {card.chapter}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => toggleFlip(card.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 cursor-pointer"
                  >
                    <RotateCw className="w-3 h-3 text-[#00D4FF]" />
                    <span>{flipped ? 'Show Formula' : '3-Line Intuition'}</span>
                  </button>
                </div>

                {!flipped ? (
                  <div className="space-y-2">
                    <p className="font-display text-sm font-bold text-white">{card.formulaTitle}</p>
                    <p className="font-mono text-sm font-bold text-emerald-300 bg-slate-900/90 border border-slate-800 rounded-lg px-3 py-2">
                      {card.formulaExpr}
                    </p>
                    <p className="text-xs text-amber-300/90">
                      <strong>Trap Guard:</strong> {card.examTrap}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold text-[#FF9E3D]">
                      Re-Derive in 20 Seconds Inside Exam Hall:
                    </p>
                    {card.derivation3Lines.map((line, i) => (
                      <p key={i} className="text-xs text-slate-200 leading-relaxed">
                        {line}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Row 3: Global Exam Form & Admit-Card Countdown Radar */}
      <div className="rounded-2xl bg-[#0B1120] border border-slate-800 p-5 space-y-3">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-5 h-5 text-emerald-400" />
          <h3 className="font-display text-base font-bold text-white">
            Global Exam Registration &amp; Admit-Card Radar
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {GLOBAL_EXAM_FORM_RADAR.map((item) => {
            const diffDays = Math.max(
              0,
              Math.ceil((new Date(item.targetDateIso).getTime() - Date.now()) / (1000 * 60 * 60 * 24))
            );
            return (
              <div
                key={item.id}
                className="p-3.5 rounded-xl bg-[#060A14]/80 border border-slate-800 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wider">
                  <span className="text-slate-400 truncate">{item.region}</span>
                  <span className="font-mono text-[#00D4FF] shrink-0 tabular-nums">{diffDays}d</span>
                </div>
                <p className="font-display text-xs font-bold text-white leading-snug">{item.exam}</p>
                <p className="text-[11px] text-slate-400">{item.milestone}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
