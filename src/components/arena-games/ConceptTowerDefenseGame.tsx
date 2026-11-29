import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpCircle,
  Crosshair,
  FastForward,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePrepskm2 } from '../../context/Prepskm2Context';
import { getGameQuestions } from '../../services/arenaQuestionBank';
import {
  loadEmpireProgress,
  saveApexProfileStats,
  saveEmpireProgress,
} from '../../services/blueprintStore';
import type { BlueprintQuestionItem } from '../../utils/chatHistoryLogic';
import {
  createWaveEnemies,
  getTurretStats,
  samplePathPoint,
  TOTAL_DEFENSE_WAVES,
  TURRET_ARCHETYPES,
  type PlacedTurret,
  type TowerEnemy,
  type TurretTypeId,
} from '../../utils/apexArcadeLogic';
import { ApexFullscreenShell, type ControlHintItem } from './ApexFullscreenShell';

interface ConceptTowerDefenseGameProps {
  onBack: () => void;
}

// Logical battlefield coordinate space (920 x 440) scaled crisply to full viewport
const LOGICAL_W = 920;
const LOGICAL_H = 440;

const WAYPOINTS = [
  { x: 30, y: 120 },
  { x: 240, y: 120 },
  { x: 240, y: 315 },
  { x: 520, y: 315 },
  { x: 520, y: 105 },
  { x: 830, y: 105 },
  { x: 830, y: 275 },
];

const TURRET_SLOTS = [
  { x: 150, y: 205 },
  { x: 365, y: 215 },
  { x: 425, y: 115 },
  { x: 635, y: 215 },
  { x: 720, y: 205 },
  { x: 365, y: 382 },
];

const CONTROLS_HELP: ControlHintItem[] = [
  { keys: '1 / 2 / 3 / 4', action: 'Select Physics Laser, Chem Splash, Maths Freezer, or NCERT Amp' },
  { keys: 'Click / Tap Slot', action: 'Place Selected Tower or Inspect Placed Tower' },
  { keys: 'Q', action: 'Quiz-to-Recharge (+100 Concept Energy, pauses wave 15s)' },
  { keys: 'Space', action: 'Toggle Battle Speed (1× / 2×)' },
  { keys: 'Esc', action: 'Pause / Exit to Apex Arena' },
];

interface BeamFx {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  ttl: number;
  splashRadius?: number;
}

const MAX_CORE_HP = 20;

export function ConceptTowerDefenseGame({ onBack }: ConceptTowerDefenseGameProps) {
  const { firebaseUser } = useAuth();
  const { recordArenaGameResult, triggerPrepsBotVictory } = usePrepskm2();
  const userScope = firebaseUser?.uid ?? 'guest';

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [status, setStatus] = useState<'title' | 'playing' | 'victory' | 'gameover'>('title');
  const [isPaused, setIsPaused] = useState(false);
  const [speedMult, setSpeedMult] = useState<1 | 2>(1);
  const [coreHp, setCoreHp] = useState(MAX_CORE_HP);
  const [energy, setEnergy] = useState(180);
  const [wave, setWave] = useState(1);
  const [score, setScore] = useState(0);
  const [selectedTurretType, setSelectedTurretType] = useState<TurretTypeId>('optics-laser');
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(null);
  const [turrets, setTurrets] = useState<PlacedTurret[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // [Q] Quiz-to-Recharge (+100 Energy) with 15s wave pause & 10s wrong cooldown
  const [rechargeQuiz, setRechargeQuiz] = useState<{
    question: BlueprintQuestionItem;
    timeLeftSec: number;
    feedback?: string;
  } | null>(null);
  const [rechargeCooldownSec, setRechargeCooldownSec] = useState(0);

  const enemiesRef = useRef<TowerEnemy[]>([]);
  const turretsRef = useRef<PlacedTurret[]>([]);
  const beamsRef = useRef<BeamFx[]>([]);
  const statusRef = useRef(status);
  const pausedRef = useRef(isPaused);
  const speedMultRef = useRef(speedMult);
  const coreHpRef = useRef(coreHp);
  const waveRef = useRef(wave);
  const scoreRef = useRef(score);
  const selectedSlotRef = useRef(selectedSlotIndex);

  turretsRef.current = turrets;
  statusRef.current = status;
  pausedRef.current = isPaused;
  speedMultRef.current = speedMult;
  coreHpRef.current = coreHp;
  waveRef.current = wave;
  scoreRef.current = score;
  selectedSlotRef.current = selectedSlotIndex;

  const notify = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2200);
  }, []);

  const flushSave = useCallback(() => {
    if (waveRef.current > 1 || scoreRef.current > 0) {
      saveApexProfileStats(userScope, { towerDefenseBestWave: waveRef.current });
    }
  }, [userScope]);

  useEffect(() => {
    document.body.dataset.state = status === 'victory' ? 'gameover' : status;
    return () => {
      delete document.body.dataset.state;
    };
  }, [status]);

  // Cooldown timer for Quiz-to-Recharge penalty (10s after wrong answer)
  useEffect(() => {
    if (rechargeCooldownSec <= 0) return;
    const id = window.setInterval(() => {
      setRechargeCooldownSec((c) => Math.max(0, c - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [rechargeCooldownSec]);

  // 15s pause countdown while Quiz-to-Recharge modal is open
  useEffect(() => {
    if (!rechargeQuiz) return;
    const id = window.setInterval(() => {
      setRechargeQuiz((prev) => {
        if (!prev) return null;
        if (prev.timeLeftSec <= 1) return null;
        return { ...prev, timeLeftSec: prev.timeLeftSec - 1 };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [rechargeQuiz]);

  const startDefense = useCallback(() => {
    setCoreHp(MAX_CORE_HP);
    setEnergy(180);
    setWave(1);
    setScore(0);
    setSpeedMult(1);
    setIsPaused(false);
    setSelectedSlotIndex(null);
    setTurrets([]);
    turretsRef.current = [];
    enemiesRef.current = createWaveEnemies(1);
    beamsRef.current = [];
    setRechargeQuiz(null);
    setRechargeCooldownSec(0);
    setStatus('playing');
  }, []);

  const openQuizRecharge = useCallback(() => {
    if (statusRef.current !== 'playing' || pausedRef.current) return;
    if (rechargeCooldownSec > 0) {
      notify(`Quiz Recharge cooling down (${rechargeCooldownSec}s left)`);
      return;
    }
    const [q] = getGameQuestions({ subject: 'Mixed', count: 1 });
    if (!q) return;
    setRechargeQuiz({ question: q, timeLeftSec: 15 });
  }, [notify, rechargeCooldownSec]);

  const handleAnswerRechargeQuiz = (optIdx: number) => {
    if (!rechargeQuiz) return;
    const isCorrect = rechargeQuiz.question.correctOptionIndices.includes(optIdx);
    if (isCorrect) {
      setEnergy((e) => e + 100);
      setScore((s) => s + 90);
      notify('+100 Concept Energy Recharged!');
      setRechargeQuiz(null);
    } else {
      setRechargeCooldownSec(10);
      notify('Incorrect! Quiz Recharge locked for 10s.');
      setRechargeQuiz(null);
    }
  };

  // Compute aura multiplier for a turret (boosted +25% if near any NCERT Amplifier)
  const getAuraBoostFor = useCallback((turret: PlacedTurret, allTurrets: PlacedTurret[]): number => {
    if (turret.type === 'ncert-amplifier') return 1;
    const hasAmp = allTurrets.some(
      (other) =>
        other.type === 'ncert-amplifier' &&
        Math.hypot(other.x - turret.x, other.y - turret.y) <=
          TURRET_ARCHETYPES['ncert-amplifier'].baseRange * (1 + (other.level - 1) * 0.12)
    );
    return hasAmp ? TURRET_ARCHETYPES['ncert-amplifier'].auraBoost ?? 1.25 : 1;
  }, []);

  const handleSlotInteract = useCallback(
    (slotIndex: number) => {
      if (statusRef.current !== 'playing' || pausedRef.current) return;
      const existing = turretsRef.current.find((t) => t.slotIndex === slotIndex);
      if (existing) {
        setSelectedSlotIndex(slotIndex);
        return;
      }
      const arch = TURRET_ARCHETYPES[selectedTurretType];
      if (energy < arch.baseCost) {
        notify(`Need ${arch.baseCost}⚡ for ${arch.name}. Press [Q] for Quiz-to-Recharge (+100⚡)!`);
        return;
      }
      const slot = TURRET_SLOTS[slotIndex];
      setEnergy((e) => e - arch.baseCost);
      setTurrets((prev) => [
        ...prev,
        {
          id: `tur-${Date.now()}-${slotIndex}`,
          slotIndex,
          type: selectedTurretType,
          level: 1,
          x: slot.x,
          y: slot.y,
          cooldownSec: 0,
          ammo: 999,
          maxAmmo: 999,
          totalSpent: arch.baseCost,
        },
      ]);
      setSelectedSlotIndex(slotIndex);
      setScore((sc) => sc + 60);
      notify(`Built ${arch.name} at Slot #${slotIndex + 1}`);
    },
    [energy, notify, selectedTurretType]
  );

  const selectedTurret = useMemo(
    () => (selectedSlotIndex !== null ? turrets.find((t) => t.slotIndex === selectedSlotIndex) ?? null : null),
    [selectedSlotIndex, turrets]
  );

  const handleUpgradeSelected = () => {
    if (!selectedTurret || selectedTurret.level >= 3) return;
    const stats = getTurretStats(selectedTurret);
    if (energy < stats.upgradeCost) {
      notify(`Need ${stats.upgradeCost}⚡ to upgrade to Lv.${selectedTurret.level + 1}. Press [Q] to recharge!`);
      return;
    }
    setEnergy((e) => e - stats.upgradeCost);
    setTurrets((prev) =>
      prev.map((t) =>
        t.id === selectedTurret.id
          ? {
              ...t,
              level: t.level + 1,
              totalSpent: (t.totalSpent ?? TURRET_ARCHETYPES[t.type].baseCost) + stats.upgradeCost,
            }
          : t
      )
    );
    setScore((s) => s + 100);
    notify(`${TURRET_ARCHETYPES[selectedTurret.type].name} upgraded to Lv.${selectedTurret.level + 1}!`);
  };

  const handleSellSelected = () => {
    if (!selectedTurret) return;
    const stats = getTurretStats(selectedTurret);
    setEnergy((e) => e + stats.sellRefund);
    setTurrets((prev) => prev.filter((t) => t.id !== selectedTurret.id));
    setSelectedSlotIndex(null);
    notify(`Sold tower for +${stats.sellRefund}⚡ (70% refund)`);
  };

  // Canvas direct click/tap mapping to build slots
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || status !== 'playing' || isPaused) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = LOGICAL_W / rect.width;
    const scaleY = LOGICAL_H / rect.height;
    const lx = (e.clientX - rect.left) * scaleX;
    const ly = (e.clientY - rect.top) * scaleY;

    let hitIdx: number | null = null;
    TURRET_SLOTS.forEach((slot, idx) => {
      if (Math.hypot(lx - slot.x, ly - slot.y) <= 32) {
        hitIdx = idx;
      }
    });
    if (hitIdx !== null) {
      handleSlotInteract(hitIdx);
    } else {
      setSelectedSlotIndex(null);
    }
  };

  // Keyboard shortcuts (1-4 towers, Q recharge, Space 1x/2x speed)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (statusRef.current !== 'playing' || pausedRef.current || rechargeQuiz) return;
      const k = e.key.toLowerCase();
      if (k === '1') setSelectedTurretType('optics-laser');
      else if (k === '2') setSelectedTurretType('organic-acid');
      else if (k === '3') setSelectedTurretType('calculus-pulse');
      else if (k === '4') setSelectedTurretType('ncert-amplifier');
      else if (k === 'q') {
        e.preventDefault();
        openQuizRecharge();
      } else if (e.code === 'Space') {
        e.preventDefault();
        setSpeedMult((m) => (m === 1 ? 2 : 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [openQuizRecharge, rechargeQuiz]);

  // Real-time Wave Simulation & Canvas Renderer
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const loop = (ts: number) => {
      const rawDt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      const dt = rawDt * speedMultRef.current;

      if (statusRef.current === 'playing' && !pausedRef.current && !rechargeQuiz) {
        const remaining: TowerEnemy[] = [];
        let coreDamageDelta = 0;
        let energyDelta = 0;
        let scoreDelta = 0;

        for (const enemy of enemiesRef.current) {
          enemy.slowTimer = Math.max(0, enemy.slowTimer - dt);
          const moveRate = enemy.slowTimer > 0 ? enemy.speed * 0.52 : enemy.speed;
          enemy.progress += moveRate * dt;
          if (enemy.progress >= 1) {
            coreDamageDelta += enemy.coreDamage;
          } else if (enemy.hp > 0) {
            remaining.push(enemy);
          } else {
            energyDelta += enemy.rewardEnergy;
            scoreDelta += enemy.rewardEnergy * 5;
          }
        }

        // Fire turrets with AoE splash, Freeze slow, and NCERT Amplifier aura boost
        const activeTurrets = turretsRef.current;
        for (const t of activeTurrets) {
          t.cooldownSec = Math.max(0, t.cooldownSec - dt);
          if (t.cooldownSec <= 0) {
            const aura = getAuraBoostFor(t, activeTurrets);
            const stats = getTurretStats(t, aura);
            const arch = TURRET_ARCHETYPES[t.type];
            const target = remaining.find((e) => {
              if (e.progress < 0 || e.hp <= 0) return false;
              const pos = samplePathPoint(WAYPOINTS, e.progress);
              return Math.hypot(pos.x - t.x, pos.y - t.y) <= stats.range;
            });
            if (target) {
              const targetPos = samplePathPoint(WAYPOINTS, target.progress);
              t.cooldownSec = stats.fireIntervalSec;

              if (arch.splashRadius) {
                for (const other of remaining) {
                  if (other.progress < 0 || other.hp <= 0) continue;
                  const opos = samplePathPoint(WAYPOINTS, other.progress);
                  if (Math.hypot(opos.x - targetPos.x, opos.y - targetPos.y) <= arch.splashRadius) {
                    other.hp -= stats.damage;
                    if (other.hp <= 0) {
                      energyDelta += other.rewardEnergy;
                      scoreDelta += other.rewardEnergy * 5;
                    }
                  }
                }
              } else {
                target.hp -= stats.damage;
                if (arch.slowFactor) {
                  target.slowTimer = Math.max(target.slowTimer, 2.4);
                }
                if (target.hp <= 0) {
                  energyDelta += target.rewardEnergy;
                  scoreDelta += target.rewardEnergy * 5;
                }
              }

              beamsRef.current.push({
                x1: t.x,
                y1: t.y,
                x2: targetPos.x,
                y2: targetPos.y,
                color: arch.color,
                ttl: 0.18,
                splashRadius: arch.splashRadius,
              });
            }
          }
        }

        enemiesRef.current = remaining.filter((e) => e.hp > 0);
        beamsRef.current = beamsRef.current
          .map((b) => ({ ...b, ttl: b.ttl - rawDt }))
          .filter((b) => b.ttl > 0);

        if (energyDelta > 0) setEnergy((e) => e + energyDelta);
        if (scoreDelta > 0) setScore((s) => s + scoreDelta);

        if (coreDamageDelta > 0) {
          const nextHp = Math.max(0, coreHpRef.current - coreDamageDelta);
          setCoreHp(nextHp);
          if (nextHp <= 0) {
            setStatus('gameover');
            saveApexProfileStats(userScope, { towerDefenseBestWave: waveRef.current });
            recordArenaGameResult({
              gameName: 'Concept Tower Defense',
              subject: 'physics',
              score: scoreRef.current,
              accuracyRatio: 0.85,
              maxCombo: waveRef.current,
              xpEarned: Math.max(60, waveRef.current * 25),
            });
          }
        } else if (enemiesRef.current.length === 0) {
          if (waveRef.current >= TOTAL_DEFENSE_WAVES) {
            // Defeated Wave 10 Negative-Mark Mega Boss!
            setStatus('victory');
            const finalScore = scoreRef.current + 1200;
            setScore(finalScore);
            saveApexProfileStats(userScope, { towerDefenseBestWave: TOTAL_DEFENSE_WAVES });
            const emp = loadEmpireProgress(userScope);
            saveEmpireProgress(userScope, { ...emp, coins: emp.coins + 150 });
            recordArenaGameResult({
              gameName: 'Concept Tower Defense — Wave 10 Boss Cleared',
              subject: 'physics',
              score: finalScore,
              accuracyRatio: 1,
              maxCombo: TOTAL_DEFENSE_WAVES,
              xpEarned: 200,
            });
            triggerPrepsBotVictory({
              title: 'Wave 10 Mega Boss Defeated!',
              subtitle: '+200 XP & +150 Empire Coins credited to your PrepsKM profile.',
              badge: 'CORE DEFENDED',
            });
          } else {
            const nextWave = waveRef.current + 1;
            setWave(nextWave);
            setEnergy((e) => e + 65);
            enemiesRef.current = createWaveEnemies(nextWave);
          }
        }
      }

      // Draw Arena Map
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#070C17';
          ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

          // Tactical grid
          ctx.strokeStyle = 'rgba(148,163,184,0.08)';
          ctx.lineWidth = 1;
          for (let x = 0; x < LOGICAL_W; x += 40) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, LOGICAL_H);
            ctx.stroke();
          }
          for (let y = 0; y < LOGICAL_H; y += 40) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(LOGICAL_W, y);
            ctx.stroke();
          }

          // Winding Exam-Trap Path
          ctx.strokeStyle = '#1e293b';
          ctx.lineWidth = 36;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          WAYPOINTS.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.stroke();

          ctx.strokeStyle = 'rgba(34,211,238,0.38)';
          ctx.lineWidth = 2;
          ctx.setLineDash([10, 10]);
          ctx.stroke();
          ctx.setLineDash([]);

          // Knowledge Core Base
          const core = WAYPOINTS[WAYPOINTS.length - 1];
          ctx.fillStyle = 'rgba(198,255,0,0.16)';
          ctx.strokeStyle = '#C6FF00';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(core.x, core.y, 34, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.font = '800 10px monospace';
          ctx.textAlign = 'center';
          ctx.fillText('KNOWLEDGE', core.x, core.y - 3);
          ctx.fillText(`CORE ${coreHpRef.current}/${MAX_CORE_HP}`, core.x, core.y + 11);

          // Draw selected tower range ring
          if (selectedSlotRef.current !== null) {
            const sel = turretsRef.current.find((t) => t.slotIndex === selectedSlotRef.current);
            if (sel) {
              const st = getTurretStats(sel);
              ctx.fillStyle = 'rgba(192,132,252,0.1)';
              ctx.strokeStyle = TURRET_ARCHETYPES[sel.type].color;
              ctx.lineWidth = 1.5;
              ctx.setLineDash([6, 6]);
              ctx.beginPath();
              ctx.arc(sel.x, sel.y, st.range, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.setLineDash([]);
            }
          }

          // Turret Build Slots & Active Turrets
          TURRET_SLOTS.forEach((slot, idx) => {
            const placed = turretsRef.current.find((t) => t.slotIndex === idx);
            const isSel = selectedSlotRef.current === idx;
            if (!placed) {
              ctx.fillStyle = 'rgba(15,23,42,0.92)';
              ctx.strokeStyle = '#22d3ee';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(slot.x, slot.y, 22, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = '#22d3ee';
              ctx.font = '800 11px monospace';
              ctx.fillText(`+${idx + 1}`, slot.x, slot.y + 4);
            } else {
              const arch = TURRET_ARCHETYPES[placed.type];
              if (placed.type === 'ncert-amplifier') {
                ctx.strokeStyle = 'rgba(249,115,22,0.28)';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.arc(slot.x, slot.y, getTurretStats(placed).range, 0, Math.PI * 2);
                ctx.stroke();
              }
              ctx.fillStyle = arch.color;
              ctx.strokeStyle = isSel ? '#C6FF00' : '#ffffff';
              ctx.lineWidth = isSel ? 3.5 : 2;
              ctx.beginPath();
              ctx.arc(slot.x, slot.y, 22, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = '#06070A';
              ctx.font = '900 11px monospace';
              ctx.fillText(`L${placed.level}`, slot.x, slot.y + 4);
            }
          });

          // Laser / Acid / Freeze Beams
          for (const b of beamsRef.current) {
            ctx.strokeStyle = b.color;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(b.x1, b.y1);
            ctx.lineTo(b.x2, b.y2);
            ctx.stroke();
            if (b.splashRadius) {
              ctx.strokeStyle = 'rgba(52,211,153,0.45)';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.arc(b.x2, b.y2, b.splashRadius * 0.5, 0, Math.PI * 2);
              ctx.stroke();
            }
          }

          // Enemies
          for (const e of enemiesRef.current) {
            if (e.progress < 0) continue;
            const pos = samplePathPoint(WAYPOINTS, e.progress);
            const r = e.archetype === 'mega-boss' ? 24 : e.archetype === 'trap-boss' ? 18 : 13;
            ctx.fillStyle = e.slowTimer > 0 ? '#38bdf8' : e.color;
            ctx.strokeStyle = e.archetype === 'mega-boss' ? '#fef08a' : '#050811';
            ctx.lineWidth = e.archetype === 'mega-boss' ? 3 : 1.5;
            ctx.beginPath();
            ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // HP Bar
            const pct = Math.max(0, e.hp / e.maxHp);
            const barW = e.archetype === 'mega-boss' ? 54 : 34;
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(pos.x - barW / 2, pos.y - r - 11, barW, 5);
            ctx.fillStyle = e.archetype === 'mega-boss' ? '#ef4444' : '#34d399';
            ctx.fillRect(pos.x - barW / 2, pos.y - r - 11, barW * pct, 5);
          }
        }
      }

      rafId = window.requestAnimationFrame(loop);
    };

    rafId = window.requestAnimationFrame(loop);
    return () => window.cancelAnimationFrame(rafId);
  }, [getAuraBoostFor, rechargeQuiz, recordArenaGameResult, triggerPrepsBotVictory, userScope]);

  const selectedStats = selectedTurret
    ? getTurretStats(selectedTurret, getAuraBoostFor(selectedTurret, turrets))
    : null;

  return (
    <ApexFullscreenShell
      gameTitle="Concept Tower Defense"
      accentHex="#C084FC"
      controlsHelp={CONTROLS_HELP}
      externalPaused={isPaused}
      onPauseChange={setIsPaused}
      onFlushSave={flushSave}
      onExit={onBack}
      hideFloatingPauseButton
    >
      {/* Top Perimeter HUD Bar */}
      <div className="shrink-0 z-20 px-3 sm:px-4 py-2.5 bg-[#0E1529] border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsPaused(true)}
            className="min-h-[40px] px-3 rounded-xl bg-[#0F172A] border border-white/15 hover:border-purple-400/60 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Pause className="w-3.5 h-3.5 text-purple-400" />
            <span>Menu (Esc)</span>
          </button>
          <span className="font-mono text-xs font-bold px-2.5 py-1 rounded-lg bg-purple-500/20 border border-purple-400/35 text-purple-200">
            Wave {wave}/{TOTAL_DEFENSE_WAVES}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-xs font-bold tabular-nums">
          <span className="px-2.5 py-1 rounded-lg bg-[#0B1120] border border-emerald-400/30 text-emerald-300 inline-flex items-center gap-1">
            <Shield className="w-3.5 h-3.5" /> Core HP {coreHp}/{MAX_CORE_HP}
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-[#0B1120] border border-[#C6FF00]/35 text-[#C6FF00] inline-flex items-center gap-1">
            <Zap className="w-3.5 h-3.5" /> {energy}⚡
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-[#0B1120] border border-white/10 text-white">
            {score} pts
          </span>
          <div className="inline-flex rounded-lg overflow-hidden border border-white/15">
            {([1, 2] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => setSpeedMult(sp)}
                className={`min-h-[34px] px-2.5 text-xs font-bold cursor-pointer inline-flex items-center gap-0.5 ${
                  speedMult === sp
                    ? 'bg-purple-500 text-white'
                    : 'bg-[#0B1120] text-slate-400 hover:text-white'
                }`}
              >
                {sp === 2 && <FastForward className="w-3 h-3" />}
                {sp}×
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Full-Viewport Tactical Battlefield + Right Tower Inspector */}
      <div ref={containerRef} className="relative flex-1 min-h-0 flex overflow-hidden bg-[#070C17]">
        <div className="relative flex-1 min-w-0 flex items-center justify-center p-2">
          <canvas
            ref={canvasRef}
            width={LOGICAL_W}
            height={LOGICAL_H}
            onClick={handleCanvasClick}
            className="w-full h-full max-w-full max-h-full object-contain cursor-crosshair block"
          />

          {/* Toast Banner */}
          {toastMsg && (
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-30 px-4 py-1.5 rounded-xl bg-[#0F172A]/95 border border-purple-400/60 font-mono text-xs font-bold text-purple-200 shadow-xl">
              {toastMsg}
            </div>
          )}

          {/* Title / Victory / Game Over Overlay */}
          {status !== 'playing' && (
            <div className="absolute inset-0 z-30 bg-[#050811]/88 flex items-center justify-center p-4">
              <div className="max-w-md w-full rounded-2xl bg-[#0F172A] border border-purple-500/40 p-6 text-center space-y-4 shadow-2xl">
                {status === 'title' ? (
                  <>
                    <Crosshair className="w-11 h-11 text-purple-400 mx-auto" />
                    <h3 className="font-display text-2xl font-bold text-white">
                      Concept Tower Defense
                    </h3>
                    <p className="text-xs text-[#94A3B8] leading-relaxed">
                      Deploy Physics Lasers, Chem Splash cannons, Maths Freezers, and NCERT Amplifiers across 10 escalating waves ending with the Negative-Mark Mega Boss. Press [Q] anytime to solve a quick question for +100⚡!
                    </p>
                    <button
                      type="button"
                      data-start="true"
                      data-testid="tower-defense-start-btn"
                      onClick={startDefense}
                      className="w-full min-h-[46px] py-3 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-display font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Play className="w-4 h-4 fill-current" />
                      Defend Knowledge Core
                    </button>
                  </>
                ) : status === 'victory' ? (
                  <>
                    <Trophy className="w-12 h-12 text-[#C6FF00] mx-auto" />
                    <h3 className="font-display text-2xl font-bold text-white">
                      Knowledge Core Saved!
                    </h3>
                    <p className="text-xs text-emerald-300 font-semibold">
                      Wave 10 Negative-Mark Mega Boss defeated · +200 XP &amp; +150 Empire Coins awarded!
                    </p>
                    <p className="font-mono text-sm text-white">Final Score: {score} pts</p>
                    <button
                      type="button"
                      onClick={startDefense}
                      className="w-full min-h-[44px] py-3 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Defend Again
                    </button>
                  </>
                ) : (
                  <>
                    <Trophy className="w-11 h-11 text-amber-400 mx-auto" />
                    <h3 className="font-display text-2xl font-bold text-white">
                      Wave {wave}/{TOTAL_DEFENSE_WAVES} Reached · {score} pts
                    </h3>
                    <p className="text-xs text-[#94A3B8]">
                      The Knowledge Core fell! Place Maths Freezers near corners and boost them with NCERT Amplifiers.
                    </p>
                    <button
                      type="button"
                      onClick={startDefense}
                      className="w-full min-h-[44px] py-3 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Play Again
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right-Side Tower Inspector Panel (when a placed turret is selected) */}
        {selectedTurret && selectedStats && status === 'playing' && (
          <aside className="w-64 shrink-0 z-20 bg-[#0E1529] border-l border-white/10 p-4 flex flex-col justify-between gap-4 overflow-y-auto">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] font-bold uppercase text-purple-300">
                  Tower Inspector
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedSlotIndex(null)}
                  className="p-1 rounded-lg text-slate-400 hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div>
                <h4 className="font-display text-lg font-bold text-white">
                  {TURRET_ARCHETYPES[selectedTurret.type].name}
                </h4>
                <p className="font-mono text-xs text-[#22D3EE]">
                  Level {selectedTurret.level} / 3 · Slot #{selectedTurret.slotIndex + 1}
                </p>
                <p className="text-xs text-[#94A3B8] mt-1">
                  {TURRET_ARCHETYPES[selectedTurret.type].description}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                <div className="p-2 rounded-xl bg-[#070B14] border border-white/10">
                  <div className="text-[#94A3B8] text-[10px]">DAMAGE</div>
                  <div className="text-white font-bold">{selectedStats.damage}</div>
                </div>
                <div className="p-2 rounded-xl bg-[#070B14] border border-white/10">
                  <div className="text-[#94A3B8] text-[10px]">RANGE</div>
                  <div className="text-white font-bold">{selectedStats.range}px</div>
                </div>
                <div className="p-2 rounded-xl bg-[#070B14] border border-white/10 col-span-2">
                  <div className="text-[#94A3B8] text-[10px]">FIRE RATE</div>
                  <div className="text-white font-bold">
                    {(1 / selectedStats.fireIntervalSec).toFixed(2)} shots/sec
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              {selectedTurret.level < 3 ? (
                <button
                  type="button"
                  data-testid="tower-upgrade-btn"
                  onClick={handleUpgradeSelected}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-[#22D3EE] hover:bg-[#38BDF8] text-[#050811] font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ArrowUpCircle className="w-4 h-4" />
                  Upgrade Lv.{selectedTurret.level + 1} ({selectedStats.upgradeCost}⚡)
                </button>
              ) : (
                <div className="w-full py-2 rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-center font-mono text-xs font-bold">
                  MAX LEVEL REACHED
                </div>
              )}
              <button
                type="button"
                data-testid="tower-sell-btn"
                onClick={handleSellSelected}
                className="w-full min-h-[40px] px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Sell (+{selectedStats.sellRefund}⚡)
              </button>
            </div>
          </aside>
        )}
      </div>

      {/* Bottom Dock: 4 Turret Archetypes + Slot Shortcuts + [Q] Quiz-to-Recharge */}
      <div className="shrink-0 z-20 px-3 py-2.5 bg-[#0E1529] border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(Object.keys(TURRET_ARCHETYPES) as TurretTypeId[]).map((tid) => {
            const arch = TURRET_ARCHETYPES[tid];
            const active = selectedTurretType === tid;
            return (
              <button
                key={tid}
                type="button"
                onClick={() => setSelectedTurretType(tid)}
                className={`min-h-[42px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition ${
                  active
                    ? 'bg-purple-500/25 border-purple-400 text-white ring-1 ring-purple-400/50'
                    : 'bg-[#0B1120] border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: arch.color }}
                />
                [{arch.hotkey}] {arch.shortName} ({arch.baseCost}⚡)
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Quick touch build slot selectors */}
          <div className="hidden lg:flex items-center gap-1">
            {TURRET_SLOTS.map((_, idx) => {
              const existing = turrets.find((t) => t.slotIndex === idx);
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={status !== 'playing'}
                  onClick={() => handleSlotInteract(idx)}
                  className={`min-h-[38px] px-2.5 rounded-lg border font-mono text-xs font-bold cursor-pointer ${
                    existing
                      ? 'bg-[#0F172A] border-purple-400/40 text-purple-200'
                      : 'bg-[#0B1120] border-white/10 text-slate-300 hover:border-[#22D3EE]'
                  }`}
                >
                  {existing ? `S${idx + 1}·L${existing.level}` : `+S${idx + 1}`}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            data-testid="tower-quiz-recharge-btn"
            disabled={status !== 'playing' || rechargeCooldownSec > 0}
            onClick={openQuizRecharge}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-50 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {rechargeCooldownSec > 0
              ? `Recharge (${rechargeCooldownSec}s)`
              : '[Q] Quiz Recharge (+100⚡)'}
          </button>
        </div>
      </div>

      {/* [Q] Quiz-to-Recharge Modal (Pauses wave for 15s) */}
      {rechargeQuiz && (
        <div className="fixed inset-0 z-[45] bg-[#050811]/85 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#0F172A] border border-purple-500/45 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#C6FF00]" />
                <h3 className="font-display font-bold text-base text-white">
                  Quiz-to-Recharge (+100⚡) · {rechargeQuiz.question.subjectName}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                  {rechargeQuiz.timeLeftSec}s
                </span>
                <button
                  type="button"
                  onClick={() => setRechargeQuiz(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <p className="text-sm text-slate-100 leading-relaxed">
              {rechargeQuiz.question.questionText}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {rechargeQuiz.question.optionTexts.map((opt, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handleAnswerRechargeQuiz(idx)}
                  className="min-h-[44px] p-3 rounded-xl bg-[#0B1120] hover:bg-purple-500/20 border border-white/15 hover:border-purple-400 text-left text-xs font-semibold text-slate-100 cursor-pointer"
                >
                  {['A', 'B', 'C', 'D'][idx]}. {opt}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </ApexFullscreenShell>
  );
}
