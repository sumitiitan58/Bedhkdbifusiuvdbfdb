import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkCheck,
  BookmarkPlus,
  Clock,
  Flame,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  Shield,
  ShieldCheck,
  Trophy,
  Zap,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePrepskm2 } from '../../context/Prepskm2Context';
import { saveApexProfileStats } from '../../services/blueprintStore';
import {
  createInitialFormulaRunnerState,
  getFormulaRunnerBank,
  getFormulaStreakMultiplier,
  resolveFormulaGatePass,
  type FormulaGateChallenge,
  type FormulaRunnerState,
  type FormulaSubjectFilter,
} from '../../utils/apexArcadeLogic';
import { ApexFullscreenShell, type ControlHintItem } from './ApexFullscreenShell';

interface FormulaRunnerGameProps {
  onBack: () => void;
}

interface ActiveGate {
  challenge: FormulaGateChallenge;
  z: number; // 0 (horizon) -> 1 (player car)
}

const REVISION_NOTES_KEY = 'prepskm_formula_revision_notes_v1';

const SUBJECT_FILTER_OPTIONS: Array<{ id: FormulaSubjectFilter; label: string; short: string }> = [
  { id: 'Mixed', label: 'Mixed JEE/NEET Blitz', short: 'Mixed Blitz' },
  { id: 'Physics', label: 'Physics Formulas', short: 'Physics' },
  { id: 'Chemistry', label: 'Physical Chemistry', short: 'Chemistry' },
  { id: 'Mathematics', label: 'Maths Identities', short: 'Maths' },
];

const CONTROLS_HELP: ControlHintItem[] = [
  { keys: 'A / ←', action: 'Steer Left Lane' },
  { keys: 'S / ↓', action: 'Center Lane' },
  { keys: 'D / →', action: 'Steer Right Lane' },
  { keys: '1 / 2 / 3', action: 'Jump Directly to Lane 1, 2, or 3' },
  { keys: 'Q', action: 'Time Slow (50% speed for 6s)' },
  { keys: 'E', action: 'Activate Shield (absorbs 1 wrong gate)' },
  { keys: 'Space', action: 'Nitro Dash (+50 pts + speed burst)' },
  { keys: 'Esc', action: 'Pause / Exit to Apex Arena' },
];

export function FormulaRunnerGame({ onBack }: FormulaRunnerGameProps) {
  const { firebaseUser } = useAuth();
  const { recordArenaGameResult } = usePrepskm2();
  const userScope = firebaseUser?.uid ?? 'guest';

  const [subjectFilter, setSubjectFilter] = useState<FormulaSubjectFilter>('Mixed');
  const activeBank = useMemo(() => getFormulaRunnerBank(subjectFilter), [subjectFilter]);
  const activeBankRef = useRef<FormulaGateChallenge[]>(activeBank);
  activeBankRef.current = activeBank;

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<FormulaRunnerState>(createInitialFormulaRunnerState());
  const gateRef = useRef<ActiveGate>({
    challenge: activeBank[0],
    z: 0.14,
  });
  const bankIdxRef = useRef(0);
  const flashRef = useRef<{ color: string; alpha: number }>({ color: '#34d399', alpha: 0 });
  const roadOffsetRef = useRef(0);
  const pausedRef = useRef(false);

  const [isPaused, setIsPaused] = useState(false);
  const [hud, setHud] = useState<FormulaRunnerState>(stateRef.current);
  const [promptBanner, setPromptBanner] = useState<FormulaGateChallenge>(activeBank[0]);
  const [mistakes, setMistakes] = useState<FormulaGateChallenge[]>([]);
  const [savedNotesConfirm, setSavedNotesConfirm] = useState(false);
  const [bannerToast, setBannerToast] = useState<string | null>(null);

  const triggerToast = useCallback((msg: string) => {
    setBannerToast(msg);
    window.setTimeout(() => {
      setBannerToast((prev) => (prev === msg ? null : prev));
    }, 1800);
  }, []);

  const syncHud = useCallback(() => {
    setHud({ ...stateRef.current });
    setPromptBanner(gateRef.current.challenge);
  }, []);

  const spawnNextGate = useCallback(() => {
    const bank = activeBankRef.current;
    bankIdxRef.current = (bankIdxRef.current + 1) % bank.length;
    const next = bank[bankIdxRef.current];
    gateRef.current = { challenge: next, z: 0.02 };
    setPromptBanner(next);
  }, []);

  const flushBestScore = useCallback(() => {
    if (stateRef.current.score > 0) {
      saveApexProfileStats(userScope, {
        formulaRunnerBestScore: stateRef.current.score,
      });
    }
  }, [userScope]);

  const startGame = useCallback(
    (filterOverride?: FormulaSubjectFilter) => {
      const bank = getFormulaRunnerBank(filterOverride ?? subjectFilter);
      activeBankRef.current = bank;
      bankIdxRef.current = Math.floor(Math.random() * bank.length);
      const fresh: FormulaRunnerState = {
        ...createInitialFormulaRunnerState(),
        status: 'playing',
      };
      stateRef.current = fresh;
      gateRef.current = {
        challenge: bank[bankIdxRef.current],
        z: 0.08,
      };
      flashRef.current = { color: '#34d399', alpha: 0 };
      setMistakes([]);
      setSavedNotesConfirm(false);
      setIsPaused(false);
      pausedRef.current = false;
      document.body.dataset.state = 'playing';
      syncHud();
    },
    [subjectFilter, syncHud]
  );

  const setLane = useCallback((lane: 0 | 1 | 2) => {
    if (stateRef.current.status !== 'playing' || pausedRef.current) return;
    stateRef.current = { ...stateRef.current, lane };
    setHud({ ...stateRef.current });
  }, []);

  const activateTimeSlow = useCallback(() => {
    const s = stateRef.current;
    if (s.status !== 'playing' || pausedRef.current || s.timeSlowCharges <= 0) return;
    stateRef.current = {
      ...s,
      timeSlowCharges: s.timeSlowCharges - 1,
      timeSlowTimer: 6.0,
    };
    flashRef.current = { color: '#22d3ee', alpha: 0.25 };
    triggerToast('TIME SLOW ACTIVE — 50% Highway Speed for 6s');
    setHud({ ...stateRef.current });
  }, [triggerToast]);

  const activateShield = useCallback(() => {
    const s = stateRef.current;
    if (s.status !== 'playing' || pausedRef.current || s.shieldCharges <= 0 || s.shieldPowerActive) {
      return;
    }
    stateRef.current = {
      ...s,
      shieldCharges: s.shieldCharges - 1,
      shieldPowerActive: true,
    };
    flashRef.current = { color: '#34d399', alpha: 0.25 };
    triggerToast('SHIELD ARMED — Absorbs 1 Wrong Gate!');
    setHud({ ...stateRef.current });
  }, [triggerToast]);

  const activateNitroDash = useCallback(() => {
    const s = stateRef.current;
    if (s.status !== 'playing' || pausedRef.current || s.nitroCharges <= 0) return;
    stateRef.current = {
      ...s,
      nitroCharges: s.nitroCharges - 1,
      nitroTimer: Math.max(s.nitroTimer, 3.0),
      score: s.score + 50,
      speedKmh: Math.min(340, s.speedKmh + 28),
    };
    flashRef.current = { color: '#C6FF00', alpha: 0.28 };
    triggerToast('NITRO DASH! +50 Bonus Points');
    setHud({ ...stateRef.current });
  }, [triggerToast]);

  const handleSaveMistakesToNotes = () => {
    if (mistakes.length === 0) return;
    try {
      const existingRaw = window.localStorage.getItem(REVISION_NOTES_KEY);
      const existing = existingRaw ? (JSON.parse(existingRaw) as Array<Record<string, string>>) : [];
      const seenIds = new Set(existing.map((item) => item.id));
      const additions = mistakes
        .filter((m) => !seenIds.has(m.id))
        .map((m) => ({
          id: m.id,
          subject: m.subject,
          concept: m.concept,
          prompt: m.prompt,
          correctFormula: m.lanes[m.correctLane],
          savedAt: new Date().toISOString(),
        }));
      window.localStorage.setItem(REVISION_NOTES_KEY, JSON.stringify([...additions, ...existing].slice(0, 120)));
      setSavedNotesConfirm(true);
    } catch {
      setSavedNotesConfirm(true);
    }
  };

  useEffect(() => {
    pausedRef.current = isPaused;
  }, [isPaused]);

  useEffect(() => {
    document.body.dataset.state = hud.status;
    return () => {
      delete document.body.dataset.state;
    };
  }, [hud.status]);

  // Responsive full-viewport canvas sizing via ResizeObserver
  useEffect(() => {
    const container = viewportRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const resize = () => {
      const w = Math.max(320, Math.floor(container.clientWidth));
      const h = Math.max(240, Math.floor(container.clientHeight));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };
    resize();

    const ro = new ResizeObserver(resize);
    ro.observe(container);
    window.addEventListener('resize', resize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, []);

  // Keyboard controls (A/←, S/↓, D/→, 1/2/3, Q, E, Space)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stateRef.current.status !== 'playing' || pausedRef.current) return;
      const key = e.key.toLowerCase();
      if (e.key === 'ArrowLeft' || key === 'a') {
        e.preventDefault();
        setLane(Math.max(0, stateRef.current.lane - 1) as 0 | 1 | 2);
      } else if (e.key === 'ArrowRight' || key === 'd') {
        e.preventDefault();
        setLane(Math.min(2, stateRef.current.lane + 1) as 0 | 1 | 2);
      } else if (e.key === 'ArrowDown' || key === 's') {
        e.preventDefault();
        setLane(1);
      } else if (key === '1') {
        setLane(0);
      } else if (key === '2') {
        setLane(1);
      } else if (key === '3') {
        setLane(2);
      } else if (key === 'q') {
        e.preventDefault();
        activateTimeSlow();
      } else if (key === 'e') {
        e.preventDefault();
        activateShield();
      } else if (e.code === 'Space') {
        e.preventDefault();
        activateNitroDash();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activateNitroDash, activateShield, activateTimeSlow, setLane]);

  // Main Canvas2D Render + Physics Loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const frame = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      const s = stateRef.current;
      if (s.status === 'playing' && !pausedRef.current) {
        const slowMult = s.timeSlowTimer > 0 ? 0.5 : 1.0;
        const speedFactor = (s.speedKmh / 180) * slowMult;
        roadOffsetRef.current = (roadOffsetRef.current + dt * 3.0 * speedFactor) % 1;
        s.distanceMeters += Math.round(dt * s.speedKmh * 0.45 * slowMult);
        s.nitroTimer = Math.max(0, s.nitroTimer - dt);
        s.timeSlowTimer = Math.max(0, s.timeSlowTimer - dt);

        // Advance formula gate toward car
        gateRef.current.z += dt * (0.19 + speedFactor * 0.085);
        if (gateRef.current.z >= 0.94) {
          const passedChallenge = gateRef.current.challenge;
          const { nextState, hitCorrect, shieldAbsorbed } = resolveFormulaGatePass(
            s,
            s.lane,
            passedChallenge.correctLane
          );
          stateRef.current = nextState;
          flashRef.current = {
            color: hitCorrect ? '#34d399' : shieldAbsorbed ? '#22d3ee' : '#f43f5e',
            alpha: 0.38,
          };

          if (!hitCorrect) {
            setMistakes((prev) =>
              prev.some((m) => m.id === passedChallenge.id) ? prev : [...prev, passedChallenge]
            );
            if (shieldAbsorbed) {
              triggerToast('Shield absorbed impact! Correct: ' + passedChallenge.lanes[passedChallenge.correctLane]);
            }
          } else if (nextState.combo > 0 && nextState.combo % 5 === 0) {
            triggerToast(`${nextState.combo}× Streak! Power-Up Charge Earned!`);
          }

          if (nextState.status === 'gameover') {
            saveApexProfileStats(userScope, {
              formulaRunnerBestScore: nextState.score,
            });
            recordArenaGameResult({
              gameName: `Formula Runner (${subjectFilter})`,
              subject: 'speedArena',
              score: nextState.score,
              accuracyRatio:
                nextState.gatesAttempted > 0
                  ? nextState.gatesCleared / nextState.gatesAttempted
                  : 0,
              maxCombo: nextState.maxCombo,
              xpEarned: Math.max(45, Math.round(nextState.score / 10)),
            });
          } else {
            spawnNextGate();
          }
          syncHud();
        }
      }

      if (flashRef.current.alpha > 0) {
        flashRef.current.alpha = Math.max(0, flashRef.current.alpha - dt * 1.4);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const W = canvas.width;
          const H = canvas.height;
          ctx.clearRect(0, 0, W, H);

          // Night Synth Highway Sky
          const sky = ctx.createLinearGradient(0, 0, 0, H * 0.42);
          sky.addColorStop(0, '#040610');
          sky.addColorStop(1, s.timeSlowTimer > 0 ? '#0c2744' : '#0f1c3a');
          ctx.fillStyle = sky;
          ctx.fillRect(0, 0, W, H);

          // Horizon glow
          const horizonY = H * 0.28;
          const glow = ctx.createRadialGradient(W / 2, horizonY, 10, W / 2, horizonY, W * 0.42);
          glow.addColorStop(0, s.timeSlowTimer > 0 ? 'rgba(34,211,238,0.28)' : 'rgba(56,189,248,0.22)');
          glow.addColorStop(1, 'rgba(4,6,16,0)');
          ctx.fillStyle = glow;
          ctx.fillRect(0, 0, W, H * 0.6);

          // Perspective Highway Surface
          const roadTopW = Math.min(W * 0.28, 340);
          const roadBotW = Math.min(W * 0.88, 1060);
          ctx.fillStyle = '#0B1120';
          ctx.beginPath();
          ctx.moveTo(W / 2 - roadTopW / 2, horizonY);
          ctx.lineTo(W / 2 + roadTopW / 2, horizonY);
          ctx.lineTo(W / 2 + roadBotW / 2, H);
          ctx.lineTo(W / 2 - roadBotW / 2, H);
          ctx.closePath();
          ctx.fill();

          // Neon Road Edges
          ctx.strokeStyle = s.timeSlowTimer > 0 ? '#22d3ee' : '#38bdf8';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(W / 2 - roadTopW / 2, horizonY);
          ctx.lineTo(W / 2 - roadBotW / 2, H);
          ctx.moveTo(W / 2 + roadTopW / 2, horizonY);
          ctx.lineTo(W / 2 + roadBotW / 2, H);
          ctx.stroke();

          // Lane Dividers
          ctx.strokeStyle = 'rgba(198,255,0,0.42)';
          ctx.lineWidth = 2;
          ctx.setLineDash([16, 16]);
          for (const frac of [-1 / 6, 1 / 6]) {
            ctx.beginPath();
            ctx.moveTo(W / 2 + roadTopW * frac, horizonY);
            ctx.lineTo(W / 2 + roadBotW * frac, H);
            ctx.stroke();
          }
          ctx.setLineDash([]);

          // Scrolling Speed Bars
          for (let i = 0; i < 9; i++) {
            const p = ((i / 9) + roadOffsetRef.current) % 1;
            const y = horizonY + Math.pow(p, 1.8) * (H - horizonY);
            const curW = roadTopW + (roadBotW - roadTopW) * Math.pow(p, 1.8);
            ctx.strokeStyle = 'rgba(34,211,238,0.16)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(W / 2 - curW / 2, y);
            ctx.lineTo(W / 2 + curW / 2, y);
            ctx.stroke();
          }

          // Incoming 3-Lane Formula Gate
          const gate = gateRef.current;
          const gz = Math.pow(Math.max(0.05, gate.z), 1.55);
          const gateY = horizonY + gz * (H - horizonY - 56);
          const gateTotalW = roadTopW + (roadBotW - roadTopW) * gz;
          const laneW = gateTotalW / 3;
          const gateH = 30 + gz * 52;

          for (let l = 0; l < 3; l++) {
            const gx = W / 2 - gateTotalW / 2 + l * laneW;
            const isSelected = stateRef.current.lane === l;
            ctx.fillStyle = isSelected ? 'rgba(34,211,238,0.32)' : 'rgba(15,23,42,0.9)';
            ctx.strokeStyle = isSelected ? '#22d3ee' : 'rgba(56,189,248,0.5)';
            ctx.lineWidth = isSelected ? 3 : 1.5;
            ctx.fillRect(gx + 5, gateY - gateH, laneW - 10, gateH);
            ctx.strokeRect(gx + 5, gateY - gateH, laneW - 10, gateH);

            ctx.fillStyle = '#f8fafc';
            const fontSize = Math.max(12, Math.min(22, Math.round(11 + gz * 11)));
            ctx.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, monospace`;
            ctx.textAlign = 'center';
            ctx.fillText(
              gate.challenge.lanes[l],
              gx + laneW / 2,
              gateY - gateH / 2 + fontSize * 0.35
            );
          }

          // Player Cyber Racer Car
          const carY = H - 76;
          const carLaneCenter =
            W / 2 - roadBotW / 2 + (stateRef.current.lane + 0.5) * (roadBotW / 3);
          const hasNitro = stateRef.current.nitroTimer > 0;
          const hasShield = stateRef.current.shieldPowerActive;

          if (hasShield) {
            ctx.strokeStyle = '#34d399';
            ctx.fillStyle = 'rgba(52,211,153,0.16)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(carLaneCenter, carY + 4, 48, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }

          if (hasNitro) {
            ctx.fillStyle = '#C6FF00';
            ctx.beginPath();
            ctx.moveTo(carLaneCenter - 18, carY + 34);
            ctx.lineTo(carLaneCenter + 18, carY + 34);
            ctx.lineTo(carLaneCenter, carY + 66 + Math.random() * 14);
            ctx.closePath();
            ctx.fill();
          }

          ctx.fillStyle = '#2563eb';
          ctx.strokeStyle = hasNitro ? '#C6FF00' : '#22d3ee';
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          ctx.roundRect(carLaneCenter - 32, carY - 24, 64, 56, 13);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#0f172a';
          ctx.fillRect(carLaneCenter - 19, carY - 12, 38, 20);

          // Hit/Damage Screen Flash
          if (flashRef.current.alpha > 0) {
            ctx.fillStyle = flashRef.current.color;
            ctx.globalAlpha = flashRef.current.alpha;
            ctx.fillRect(0, 0, W, H);
            ctx.globalAlpha = 1;
          }
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [recordArenaGameResult, spawnNextGate, subjectFilter, syncHud, triggerToast, userScope]);

  const streakMult = getFormulaStreakMultiplier(hud.combo);

  return (
    <ApexFullscreenShell
      gameTitle="Formula Runner"
      accentHex="#22D3EE"
      controlsHelp={CONTROLS_HELP}
      externalPaused={isPaused}
      onPauseChange={setIsPaused}
      onFlushSave={flushBestScore}
      onExit={onBack}
      hideFloatingPauseButton
    >
      {/* Top Perimeter HUD Bar */}
      <div className="shrink-0 z-20 px-3 sm:px-4 py-2.5 bg-[#091124] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsPaused(true)}
            className="min-h-[40px] px-3 rounded-xl bg-[#0F172A] border border-white/15 hover:border-[#22D3EE]/60 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5 text-[#22D3EE]" />
            <span>Menu (Esc)</span>
          </button>
          <span className="px-2.5 py-1 rounded-lg bg-[#22D3EE]/15 border border-[#22D3EE]/35 font-mono text-[11px] font-bold text-[#22D3EE]">
            {SUBJECT_FILTER_OPTIONS.find((f) => f.id === subjectFilter)?.short}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3 font-mono text-xs font-bold tabular-nums">
          <span className="px-2.5 py-1 rounded-lg bg-[#0B1120] border border-white/10 text-[#C6FF00] inline-flex items-center gap-1">
            <Gauge className="w-3.5 h-3.5" /> {hud.speedKmh} km/h
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-[#0B1120] border border-amber-400/30 text-amber-300 inline-flex items-center gap-1">
            <Flame className="w-3.5 h-3.5" /> {hud.combo} Streak ({streakMult}×)
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-[#0B1120] border border-emerald-400/30 text-emerald-300 inline-flex items-center gap-1">
            <Shield className="w-3.5 h-3.5" /> {hud.shields}/{hud.maxShields}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-[#0F172A] border border-[#22D3EE]/35 text-white">
            {hud.score} pts
          </span>
        </div>
      </div>

      {/* Live Formula Prompt Banner */}
      <div className="shrink-0 z-20 px-4 py-2.5 bg-[#070B14] border-b border-white/10 text-center">
        <span className="text-[11px] font-mono uppercase text-[#22D3EE] mr-2">
          [{promptBanner.subject} · {promptBanner.concept}]
        </span>
        <span className="font-display font-bold text-sm sm:text-lg text-white">
          {promptBanner.prompt}
        </span>
      </div>

      {/* Responsive Full-Viewport Highway Canvas */}
      <div ref={viewportRef} className="relative flex-1 w-full min-h-0 overflow-hidden bg-[#040610]">
        <canvas ref={canvasRef} className="block w-full h-full" />

        {/* Live Power-Up / Streak Toast */}
        {bannerToast && hud.status === 'playing' && (
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 px-4 py-1.5 rounded-xl bg-[#0F172A]/95 border border-[#22D3EE]/60 font-mono text-xs font-bold text-[#22D3EE] shadow-xl">
            {bannerToast}
          </div>
        )}

        {/* Title / Game Over Overlay */}
        {hud.status !== 'playing' && (
          <div className="absolute inset-0 z-30 bg-[#050811]/88 flex items-center justify-center p-4 overflow-y-auto">
            <div className="max-w-lg w-full rounded-2xl bg-[#0F172A] border border-[#22D3EE]/35 p-6 text-center space-y-4 shadow-2xl my-auto">
              {hud.status === 'title' ? (
                <>
                  <Zap className="w-11 h-11 text-[#22D3EE] mx-auto" />
                  <h3 className="font-display text-2xl font-bold text-white">
                    Formula Runner
                  </h3>
                  <p className="text-xs text-[#94A3B8] leading-relaxed">
                    High-speed JEE/NEET formula racer. Swerve through the correct formula gate to chain 1×→2×→3×→5× multipliers and charge Time Slow, Shield &amp; Nitro Dash power-ups!
                  </p>

                  {/* Pre-Run Subject Filter Selector */}
                  <div className="space-y-2 text-left">
                    <p className="font-mono text-[11px] uppercase tracking-wider text-[#22D3EE] text-center">
                      Select Formula Track
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {SUBJECT_FILTER_OPTIONS.map((opt) => {
                        const active = subjectFilter === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            data-testid={`formula-filter-${opt.id.toLowerCase()}`}
                            onClick={() => {
                              setSubjectFilter(opt.id);
                              const bank = getFormulaRunnerBank(opt.id);
                              gateRef.current = { challenge: bank[0], z: 0.14 };
                              setPromptBanner(bank[0]);
                            }}
                            className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition ${
                              active
                                ? 'bg-[#22D3EE]/20 border-[#22D3EE] text-[#22D3EE]'
                                : 'bg-[#0B1120] border-white/10 text-slate-300 hover:border-white/25'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    data-start="true"
                    data-testid="formula-runner-start-btn"
                    onClick={() => startGame()}
                    className="w-full min-h-[46px] py-3 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-display font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Start Race
                  </button>
                </>
              ) : (
                <>
                  <Trophy className="w-11 h-11 text-amber-400 mx-auto" />
                  <h3 className="font-display text-2xl font-bold text-white">
                    Run Complete — {hud.score} pts
                  </h3>
                  <div className="grid grid-cols-3 gap-2 font-mono text-xs">
                    <div className="p-2.5 rounded-xl bg-[#0B1120] border border-white/10">
                      <div className="text-[#94A3B8]">CLEARED</div>
                      <div className="text-emerald-300 font-bold text-sm">
                        {hud.gatesCleared}/{hud.gatesAttempted}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#0B1120] border border-white/10">
                      <div className="text-[#94A3B8]">MAX STREAK</div>
                      <div className="text-amber-300 font-bold text-sm">{hud.maxCombo}×</div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#0B1120] border border-white/10">
                      <div className="text-[#94A3B8]">DISTANCE</div>
                      <div className="text-[#22D3EE] font-bold text-sm">{hud.distanceMeters}m</div>
                    </div>
                  </div>

                  {/* Post-Run Mistake Deck */}
                  {mistakes.length > 0 && (
                    <div className="text-left rounded-xl bg-[#070B14] border border-rose-500/30 p-3 space-y-2 max-h-48 overflow-y-auto">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[11px] font-bold uppercase text-rose-300">
                          Post-Run Mistake Deck ({mistakes.length})
                        </span>
                        <button
                          type="button"
                          data-testid="formula-save-notes-btn"
                          onClick={handleSaveMistakesToNotes}
                          disabled={savedNotesConfirm}
                          className="px-2.5 py-1 rounded-lg bg-[#22D3EE]/15 hover:bg-[#22D3EE]/25 border border-[#22D3EE]/40 text-[#22D3EE] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-75"
                        >
                          {savedNotesConfirm ? (
                            <>
                              <BookmarkCheck className="w-3.5 h-3.5" /> Saved to Notes
                            </>
                          ) : (
                            <>
                              <BookmarkPlus className="w-3.5 h-3.5" /> Save to Revision Notes
                            </>
                          )}
                        </button>
                      </div>
                      {mistakes.map((m) => (
                        <div
                          key={m.id}
                          className="p-2 rounded-lg bg-[#0F172A] border border-white/10 text-xs flex items-center justify-between gap-2"
                        >
                          <span className="text-slate-300">{m.prompt}</span>
                          <span className="font-mono font-bold text-emerald-300 shrink-0">
                            {m.lanes[m.correctLane]}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => startGame()}
                      className="min-h-[44px] py-2.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Race Again
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        stateRef.current = createInitialFormulaRunnerState();
                        syncHud();
                      }}
                      className="min-h-[44px] py-2.5 rounded-xl bg-[#0B1120] border border-white/15 hover:border-[#22D3EE]/50 text-slate-200 font-bold text-sm cursor-pointer"
                    >
                      Change Subject
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Perimeter Controls: Power-Ups + Touch/Click Lanes */}
      {hud.status === 'playing' && (
        <div className="shrink-0 z-20 px-3 py-2.5 bg-[#091124] border-t border-white/10 space-y-2">
          {/* Power-Up Strip */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              disabled={hud.timeSlowCharges <= 0}
              onClick={activateTimeSlow}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl border font-mono text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 ${
                hud.timeSlowTimer > 0
                  ? 'bg-[#22D3EE] text-[#050811] border-[#22D3EE]'
                  : 'bg-[#0B1120] border-[#22D3EE]/40 text-[#22D3EE] hover:bg-[#22D3EE]/15'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              [Q] Time Slow ({hud.timeSlowCharges})
              {hud.timeSlowTimer > 0 && ` · ${hud.timeSlowTimer.toFixed(1)}s`}
            </button>

            <button
              type="button"
              disabled={hud.shieldCharges <= 0 || hud.shieldPowerActive}
              onClick={activateShield}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl border font-mono text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 ${
                hud.shieldPowerActive
                  ? 'bg-emerald-400 text-[#050811] border-emerald-300'
                  : 'bg-[#0B1120] border-emerald-400/40 text-emerald-300 hover:bg-emerald-400/15'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              [E] {hud.shieldPowerActive ? 'Shield Armed' : `Shield (${hud.shieldCharges})`}
            </button>

            <button
              type="button"
              disabled={hud.nitroCharges <= 0}
              onClick={activateNitroDash}
              className="min-h-[40px] px-3 py-1.5 rounded-xl border border-[#C6FF00]/40 bg-[#0B1120] hover:bg-[#C6FF00]/15 text-[#C6FF00] font-mono text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Zap className="w-3.5 h-3.5" />
              [Space] Nitro Dash ({hud.nitroCharges})
            </button>
          </div>

          {/* 3-Lane Touch / Click Buttons (>= 44px height) */}
          <div className="grid grid-cols-3 gap-2 max-w-4xl mx-auto">
            {([0, 1, 2] as const).map((laneIdx) => (
              <button
                key={laneIdx}
                type="button"
                onClick={() => setLane(laneIdx)}
                className={`min-h-[46px] px-2.5 py-2 rounded-xl font-mono text-xs sm:text-sm font-bold border transition cursor-pointer ${
                  hud.lane === laneIdx
                    ? 'bg-[#22D3EE] text-[#050811] border-[#22D3EE] shadow-lg'
                    : 'bg-[#0F172A] text-slate-100 border-white/15 hover:border-[#22D3EE]/60'
                }`}
              >
                [{laneIdx + 1}] {promptBanner.lanes[laneIdx]}
              </button>
            ))}
          </div>
        </div>
      )}
    </ApexFullscreenShell>
  );
}
