import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ArrowLeft,
  ArrowUp,
  Crosshair,
  Crown,
  Flag,
  Flame,
  Handshake,
  Menu,
  Play,
  Sparkles,
  Tv,
  X,
  Zap,
} from 'lucide-react';
import { ApexFullscreenShell, type ControlHintItem } from './ApexFullscreenShell';
import { BubbleFormulaGame } from './BubbleFormulaGame';
import { useAuth } from '../../context/AuthContext';
import { usePlatformData } from '../../context/PlatformDataContext';
import { usePrepskm2 } from '../../context/Prepskm2Context';
import {
  loadBlueprintQuestions,
  loadEmpireProgress,
  pickArenaQuestion,
  saveEmpireProgress,
} from '../../services/blueprintStore';
import type { BlueprintQuestionItem, DifficultyTier } from '../../utils/chatHistoryLogic';
import {
  applyPaldaAnswer,
  applyZoneBossDefeat,
  computeQuizRewardCoins,
  generateMatchedRivals,
  getActionCoinCost,
  getEffectiveAvatarColors,
  getMatchmakingBracket,
  getRobotAvatarSpec,
  getWeaponTierSpec,
  resolvePaldaOutcome,
  ROBOT_AVATARS,
  selectDifficultyForStake,
  speedUpConstructionPlot,
  startHouseConstructionPlot,
  startPaldaBattle,
  tickConstructionPlots,
  upgradeEmpireWeapon,
  ZONE_BOSSES,
  type EmpireActionType,
  type EmpireSaveState,
  type PaldaBattleState,
  type RivalEmpireSpec,
  type RobotAvatarId,
  type ZoneBossSpec,
} from '../../utils/empireBuilderLogic';
import {
  filterByCurriculumChapters,
  loadCurriculumSettings,
  saveCurriculumSettings,
  type CurriculumSettings,
} from '../../utils/curriculumFilterLogic';
import { enqueueOfflineProgress } from '../../utils/offlineSyncManager';
import { EmpireAudioEngine, type AssemblyMusicTrack } from './empire3d/empireAudio';
import {
  buildEmpireWorld,
  buildRobotAvatar,
  createNameTagSprite,
  syncEmpireStructuresInWorld,
  type LaserBoltEntity,
  type WorldRefs,
} from './empire3d/empireWorldBuilder';
import { VirtualJoystick } from './empire3d/VirtualJoystick';
import { StudyTvPlayerModal } from './empire3d/StudyTvPlayerModal';
import { EmpireMenuDrawer } from './empire3d/EmpireMenuDrawer';

interface EmpireBuilderGameProps {
  onBack: () => void;
}

const EMPIRE_CONTROLS_HELP: ControlHintItem[] = [
  { keys: 'Joystick / WASD', action: 'Move Avatar / Drive Gaadi or Ghoda Gaadi' },
  { keys: 'Drag Screen', action: 'Orbit 3D Camera' },
  { keys: 'AIM / FIRE / JUMP', action: 'Touch buttons or Q / F / Space' },
  { keys: 'Menu Button', action: 'Build House, Quiz Speed-Up, Study TV, Bosses, Bubble Game & Curriculum' },
  { keys: 'V / M / Esc', action: '1P-3P Camera / Full Territory Map / Pause' },
];

export function EmpireBuilderGame({ onBack }: EmpireBuilderGameProps) {
  const { firebaseUser, profile } = useAuth();
  const { materials } = usePlatformData();
  const { recordArenaGameResult, triggerPrepsBotVictory } = usePrepskm2();
  const userScope = firebaseUser?.uid ?? 'guest';

  const [empire, setEmpire] = useState<EmpireSaveState>(() => loadEmpireProgress(userScope));
  const [curriculum, setCurriculum] = useState<CurriculumSettings>(() => loadCurriculumSettings());
  const [phase, setPhase] = useState<'title' | 'playing'>('title');
  const [isPaused, setIsPaused] = useState(false);
  const [menuDrawerOpen, setMenuDrawerOpen] = useState(false);
  const [cameraMode, setCameraMode] = useState<'3p' | '1p'>('3p');
  const [scopeZoom, setScopeZoom] = useState(false);
  const [drivingMode, setDrivingMode] = useState<'foot' | 'gaadi' | 'ghoda'>('foot');
  const [fullMapOpen, setFullMapOpen] = useState(false);
  const [studyTvOpen, setStudyTvOpen] = useState(false);
  const [bubbleGameOpen, setBubbleGameOpen] = useState(false);
  const [musicMenuOpen, setMusicMenuOpen] = useState(false);
  const [warModalOpen, setWarModalOpen] = useState(false);
  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const [nearbyBoss, setNearbyBoss] = useState<ZoneBossSpec | null>(null);

  // Universal Quiz-Gated Action Modal (including Construction Quiz Speed-Up)
  const [quizModal, setQuizModal] = useState<{
    action: EmpireActionType;
    title: string;
    costCoins: number;
    plotId?: string;
    question: BlueprintQuestionItem;
    feedback?: string;
  } | null>(null);

  // Active AI Zone Boss Battle Modal
  const [bossBattle, setBossBattle] = useState<{
    boss: ZoneBossSpec;
    hp: number;
    maxHp: number;
    question: BlueprintQuestionItem;
    feedback?: string;
  } | null>(null);

  // Palda (Tug-of-War) Quiz Warfare State
  const [paldaBattle, setPaldaBattle] = useState<PaldaBattleState | null>(null);
  const [paldaQuestion, setPaldaQuestion] = useState<BlueprintQuestionItem | null>(null);
  const [paldaTimerSec, setPaldaTimerSec] = useState(20);
  const paldaStartMsRef = useRef(Date.now());

  // Mount & Input Refs
  const mountRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const worldRef = useRef<WorldRefs | null>(null);
  const audioRef = useRef<EmpireAudioEngine | null>(null);
  const keysRef = useRef<Record<string, boolean>>({});
  const joystickRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const yawRef = useRef(0);
  const pitchRef = useRef(0.24);
  const draggingRef = useRef(false);
  const lastPointerRef = useRef({ x: 0, y: 0 });
  const playerVelYRef = useRef(0);
  const groundedRef = useRef(true);
  const boltsRef = useRef<LaserBoltEntity[]>([]);
  const sceneRef = useRef<THREE.Scene | null>(null);

  const empireRef = useRef(empire);
  empireRef.current = empire;
  const curriculumRef = useRef(curriculum);
  curriculumRef.current = curriculum;
  const cameraModeRef = useRef(cameraMode);
  cameraModeRef.current = cameraMode;
  const scopeZoomRef = useRef(scopeZoom);
  scopeZoomRef.current = scopeZoom;
  const drivingModeRef = useRef(drivingMode);
  drivingModeRef.current = drivingMode;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const avatarSpec = useMemo(() => getRobotAvatarSpec(empire.avatarId), [empire.avatarId]);
  const weaponSpec = useMemo(() => getWeaponTierSpec(empire.weaponTier ?? 1), [empire.weaponTier]);
  const matchmakingBracket = useMemo(() => getMatchmakingBracket(empire.areaSqFt), [empire.areaSqFt]);
  const matchedRivals = useMemo(
    () =>
      generateMatchedRivals(
        empire.areaSqFt,
        empire.alliedEmpires.map((a) => a.id)
      ),
    [empire.areaSqFt, empire.alliedEmpires]
  );

  // Pick a curriculum-filtered question (falls back gracefully to full bank if none selected)
  const pickCurriculumQuestion = useCallback(
    (difficulty?: DifficultyTier, subjectFilter?: string, excludeIds: string[] = []): BlueprintQuestionItem => {
      const selectedIds = curriculumRef.current.selectedChapterIds;
      const all = loadBlueprintQuestions().filter(
        (q) =>
          q.publishedTargets.includes('apex-arena') &&
          q.optionTexts.length >= 2 &&
          q.correctOptionIndices.length > 0
      );
      const excludeSet = new Set(excludeIds);
      let pool = filterByCurriculumChapters(all, selectedIds).filter(
        (q) => !excludeSet.has(q.id)
      );

      if (pool.length === 0) {
        return pickArenaQuestion(difficulty, subjectFilter, excludeIds);
      }
      if (subjectFilter) {
        const sub = pool.filter((q) => q.subjectName.toLowerCase() === subjectFilter.toLowerCase());
        if (sub.length > 0) pool = sub;
      }
      if (difficulty) {
        const diff = pool.filter((q) => q.difficultyTier === difficulty);
        if (diff.length > 0) pool = diff;
      }
      return pool[Math.floor(Math.random() * pool.length)] ?? pickArenaQuestion(difficulty, subjectFilter, excludeIds);
    },
    []
  );

  // Persist Empire state automatically & enqueue offline sync when disconnected
  useEffect(() => {
    saveEmpireProgress(userScope, empire);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      enqueueOfflineProgress('empire-save', `Empire ${empire.areaSqFt} ft² · ${empire.coins}c`, {
        areaSqFt: empire.areaSqFt,
        coins: empire.coins,
        housesBuilt: empire.housesBuilt,
      });
    }
  }, [empire, userScope]);

  // Mirror state for browser testability
  useEffect(() => {
    document.body.dataset.state = phase === 'title' ? 'title' : 'playing';
    return () => {
      delete document.body.dataset.state;
    };
  }, [phase]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3400);
  }, []);

  // Init Web Audio engine
  useEffect(() => {
    audioRef.current = new EmpireAudioEngine();
    return () => {
      audioRef.current?.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.enabled = sfxEnabled;
      if (!sfxEnabled) audioRef.current.stopStageMusic();
    }
  }, [sfxEnabled]);

  // Live 1Hz Construction Countdown Ticker while in 3D open world
  useEffect(() => {
    if (phase !== 'playing' || isPaused || bubbleGameOpen) return;
    const id = window.setInterval(() => {
      setEmpire((prev) => {
        if (!prev.activeConstructions || prev.activeConstructions.length === 0) return prev;
        const { next, completedCount } = tickConstructionPlots(prev, 1);
        if (completedCount > 0) {
          audioRef.current?.playSfx('victory');
          showToast(`House construction complete! +${completedCount * 25} sq. ft. added.`);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, isPaused, bubbleGameOpen, showToast]);

  // Rebuild player avatar mesh dynamically when player switches bot skin or armor paint finish
  useEffect(() => {
    const world = worldRef.current;
    const scene = sceneRef.current;
    if (!world || !scene || phase !== 'playing') return;

    const oldPos = world.playerGroup.position.clone();
    const oldRotY = world.playerGroup.rotation.y;
    const oldVis = world.playerGroup.visible;
    scene.remove(world.playerGroup);

    const baseSpec = getRobotAvatarSpec(empire.avatarId);
    const effectiveColors = getEffectiveAvatarColors(empire.avatarId, empire.paintPresetId);
    const tintedSpec = {
      ...baseSpec,
      primaryColor: effectiveColors.primaryColor,
      accentColor: effectiveColors.accentColor,
      visorColor: effectiveColors.visorColor,
    };

    const nextPlayer = buildRobotAvatar(tintedSpec, 1.05);
    nextPlayer.position.copy(oldPos);
    nextPlayer.rotation.y = oldRotY;
    nextPlayer.visible = oldVis;
    const nextTag = createNameTagSprite(empire.playerNameTag, effectiveColors.accentColor);
    nextTag.position.set(0, 3.55, 0);
    nextPlayer.add(nextTag);
    scene.add(nextPlayer);

    world.playerGroup = nextPlayer;
    world.nameSprite = nextTag;
  }, [empire.avatarId, empire.paintPresetId, empire.playerNameTag, phase]);

  // Jump helper shared by Spacebar + Touch Jump button
  const triggerJump = useCallback(() => {
    if (groundedRef.current) {
      playerVelYRef.current = 11.5;
      groundedRef.current = false;
    }
  }, []);

  // Fire Cyber-Blaster laser bolt scaled by Weapon Tier (Mk I - Mk IV)
  const fireCyberBlaster = useCallback(() => {
    const world = worldRef.current;
    const scene = sceneRef.current;
    if (!world || !scene || phaseRef.current !== 'playing') return;

    const curWeapon = getWeaponTierSpec(empireRef.current.weaponTier ?? 1);
    audioRef.current?.playSfx('laser');
    const dir = new THREE.Vector3(
      -Math.sin(yawRef.current),
      -Math.sin(pitchRef.current) * 0.4,
      -Math.cos(yawRef.current)
    ).normalize();

    const boltGeo = new THREE.BoxGeometry(0.18 + curWeapon.tier * 0.03, 0.18 + curWeapon.tier * 0.03, 1.5);
    const boltMat = new THREE.MeshStandardMaterial({
      color: curWeapon.boltHex,
      emissive: curWeapon.boltHex,
      emissiveIntensity: 1.05,
    });
    const mesh = new THREE.Mesh(boltGeo, boltMat);
    mesh.position.copy(world.playerGroup.position).add(new THREE.Vector3(0, 1.45, 0));
    mesh.lookAt(mesh.position.clone().add(dir));
    scene.add(mesh);
    boltsRef.current.push({
      mesh,
      vel: dir.multiplyScalar(curWeapon.boltSpeed),
      ttl: 1.5,
      fromPlayer: true,
    });
  }, []);

  // Spawn a physical 3D House Construction Plot in clear sight ahead of the player (clear of central fountain)
  const handleStartHouseConstruction = useCallback(() => {
    const world = worldRef.current;
    let customCoords: { x: number; z: number } | undefined;
    if (world) {
      let fx = world.playerGroup.position.x - Math.sin(yawRef.current) * 14 + Math.cos(yawRef.current) * 8;
      let fz = world.playerGroup.position.z - Math.cos(yawRef.current) * 14 - Math.sin(yawRef.current) * 8;
      // Keep clear of central fountain at (0,0) radius 10
      if (Math.hypot(fx, fz) < 11.5) {
        fx = fx >= 0 ? 14 : -14;
        fz = Math.min(8, Math.max(-10, fz));
      }
      customCoords = {
        x: Math.max(-52, Math.min(52, Math.round(fx))),
        z: Math.max(-44, Math.min(44, Math.round(fz))),
      };
    }
    const res = startHouseConstructionPlot(empireRef.current, customCoords);
    if (res.error || !res.plot) {
      showToast(res.error ?? 'Could not start house construction.');
      return;
    }
    audioRef.current?.playSfx('build');
    setEmpire(res.next);
    showToast(`${res.plot.label} plot spawned! Tap "Quiz Speed-Up" to finish instantly.`);
  }, [showToast]);

  // Open Quiz Speed-Up MCQ modal for an active construction plot
  const handleTriggerSpeedUpQuiz = useCallback(
    (plotId?: string) => {
      const plots = empireRef.current.activeConstructions ?? [];
      if (plots.length === 0) {
        showToast('No active construction plot. Tap "Build House" in Menu first!');
        return;
      }
      const q = pickCurriculumQuestion('Easy');
      setQuizModal({
        action: 'speedup-construction',
        title: 'Quiz Speed-Up — Finish House Instantly',
        costCoins: 0,
        plotId: plotId ?? plots[0].id,
        question: q,
      });
    },
    [pickCurriculumQuestion, showToast]
  );

  // Challenge an AI Zone Boss (teleports/focuses encounter modal with curriculum-filtered strikes)
  const handleChallengeBoss = useCallback(
    (boss: ZoneBossSpec) => {
      const q = pickCurriculumQuestion(boss.difficulty, boss.subjectFocus);
      setBossBattle({
        boss,
        hp: boss.maxHp,
        maxHp: boss.maxHp,
        question: q,
      });
    },
    [pickCurriculumQuestion]
  );

  const handleBossStrikeAnswer = (optIdx: number) => {
    if (!bossBattle) return;
    const isCorrect = bossBattle.question.correctOptionIndices.includes(optIdx);
    const curWeapon = getWeaponTierSpec(empire.weaponTier ?? 1);

    if (!isCorrect) {
      audioRef.current?.playSfx('wrong');
      setBossBattle((prev) =>
        prev
          ? {
              ...prev,
              feedback: `Shield deflected your shot! Hint: ${prev.question.solutionText}`,
              question: pickCurriculumQuestion(prev.boss.difficulty, prev.boss.subjectFocus, [
                prev.question.id,
              ]),
            }
          : null
      );
      return;
    }

    const strikeDamage = Math.round(95 + curWeapon.damage * 1.15);
    const nextHp = Math.max(0, bossBattle.hp - strikeDamage);
    audioRef.current?.playSfx('hit');

    if (nextHp <= 0) {
      audioRef.current?.playSfx('victory');
      const { next, firstTimeUnlock } = applyZoneBossDefeat(empireRef.current, bossBattle.boss);
      setEmpire(next);
      recordArenaGameResult({
        gameName: `Zone Boss — ${bossBattle.boss.name}`,
        subject: 'speedArena',
        score: bossBattle.boss.rewardCoins * 5,
        accuracyRatio: 1,
        maxCombo: 3,
        xpEarned: firstTimeUnlock ? 300 : 120,
      });
      triggerPrepsBotVictory({
        title: `${bossBattle.boss.name} Defeated!`,
        subtitle: firstTimeUnlock
          ? `Unlocked ${bossBattle.boss.unlocksZone} · +${bossBattle.boss.rewardCoins} Coins & +${bossBattle.boss.rewardAreaSqFt} ft²`
          : `Rematch cleared! +${Math.round(bossBattle.boss.rewardCoins * 0.4)} Bonus Coins`,
        badge: 'BOSS CLEARED',
      });
      setBossBattle(null);
      showToast(
        firstTimeUnlock
          ? `Zone Unlocked: ${bossBattle.boss.unlocksZone}! +${bossBattle.boss.rewardCoins} Coins`
          : `${bossBattle.boss.name} defeated again!`
      );
      return;
    }

    setBossBattle((prev) =>
      prev
        ? {
            ...prev,
            hp: nextHp,
            feedback: `Direct Critical Hit! −${strikeDamage} Boss HP (${nextHp}/${prev.maxHp} left)`,
            question: pickCurriculumQuestion(prev.boss.difficulty, prev.boss.subjectFocus, [
              prev.question.id,
            ]),
          }
        : null
    );
  };

  // Open Universal Quiz-Gated Action Modal
  const openQuizGate = useCallback(
    (action: EmpireActionType, title: string) => {
      const cost = getActionCoinCost(action, empireRef.current.avatarId);
      if (cost > 0 && empireRef.current.coins < cost) {
        showToast(`Need ${cost} Empire Coins! Play Bubble Formula or Earn Coins Quiz.`);
        return;
      }
      const diff = selectDifficultyForStake(action, empireRef.current.areaSqFt);
      const q = pickCurriculumQuestion(diff);
      setQuizModal({ action, title, costCoins: cost, question: q });
    },
    [pickCurriculumQuestion, showToast]
  );

  const handleQuizAnswer = (optIdx: number) => {
    if (!quizModal) return;
    const isCorrect = quizModal.question.correctOptionIndices.includes(optIdx);
    if (!isCorrect) {
      audioRef.current?.playSfx('wrong');
      setEmpire((prev) => ({ ...prev, quizStreak: 0 }));
      setQuizModal((prev) =>
        prev ? { ...prev, feedback: `Not quite! Hint: ${prev.question.solutionText}` } : null
      );
      return;
    }

    const rewardCoins = computeQuizRewardCoins(
      quizModal.question.difficultyTier,
      empire.quizStreak + 1,
      empire.avatarId
    );
    audioRef.current?.playSfx(
      quizModal.action === 'speedup-construction' || quizModal.action.startsWith('build')
        ? 'build'
        : 'coin'
    );

    if (quizModal.action === 'speedup-construction') {
      setEmpire((prev) => {
        const { next } = speedUpConstructionPlot(prev, quizModal.plotId, 45);
        return {
          ...next,
          coins: next.coins + rewardCoins,
          quizStreak: next.quizStreak + 1,
          totalQuestionsSolved: next.totalQuestionsSolved + 1,
        };
      });
      showToast(`Instant Construction Complete! +25 sq. ft. & +${rewardCoins} Coins.`);
      setQuizModal(null);
      return;
    }

    setEmpire((prev) => {
      const next: EmpireSaveState = {
        ...prev,
        coins: Math.max(0, prev.coins - quizModal.costCoins + rewardCoins),
        quizStreak: prev.quizStreak + 1,
        totalQuestionsSolved: prev.totalQuestionsSolved + 1,
      };
      if (quizModal.action === 'build-house') {
        next.housesBuilt = Math.min(8, prev.housesBuilt + 1);
        next.areaSqFt = prev.areaSqFt + 25;
      } else if (quizModal.action === 'build-tower') {
        next.watchtowersBuilt = Math.min(4, prev.watchtowersBuilt + 1);
        next.areaSqFt = prev.areaSqFt + 35;
      } else if (quizModal.action === 'build-wall') {
        next.wallsBuilt = Math.min(4, prev.wallsBuilt + 1);
        next.areaSqFt = prev.areaSqFt + 20;
      } else if (quizModal.action === 'summon-gaadi') {
        next.hasGaadi = true;
      } else if (quizModal.action === 'summon-ghoda-gaadi') {
        next.hasGhodaGaadi = true;
      } else if (quizModal.action === 'summon-senapati') {
        next.hasSenapati = true;
      } else if (quizModal.action === 'deploy-guard') {
        next.guardRobots = prev.guardRobots + 1;
      } else if (quizModal.action === 'unlock-chest') {
        next.unlockedChests = prev.unlockedChests + 1;
        next.coins += 65;
      }
      return next;
    });

    if (quizModal.action === 'summon-gaadi') setDrivingMode('gaadi');
    if (quizModal.action === 'summon-ghoda-gaadi') setDrivingMode('ghoda');
    showToast(`+${rewardCoins} Coins! ${quizModal.title} completed.`);
    setQuizModal(null);
  };

  // Start Palda Tug-of-War Battle
  const handleStartPalda = (rival: RivalEmpireSpec) => {
    const battle = startPaldaBattle(rival);
    const q = pickCurriculumQuestion(rival.difficulty);
    setPaldaBattle(battle);
    setPaldaQuestion(q);
    setPaldaTimerSec(20 + avatarSpec.quizTimeBonusSec);
    paldaStartMsRef.current = Date.now();
  };

  // Palda countdown timer
  useEffect(() => {
    if (!paldaBattle || paldaBattle.status !== 'active') return;
    const id = window.setInterval(() => {
      setPaldaTimerSec((t) => {
        if (t <= 1) {
          const updated = applyPaldaAnswer(paldaBattle, false, 20);
          setPaldaBattle(updated);
          if (updated.status === 'active') {
            setPaldaQuestion(pickCurriculumQuestion(updated.rival.difficulty));
            paldaStartMsRef.current = Date.now();
            return 20 + avatarSpec.quizTimeBonusSec;
          }
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [paldaBattle, avatarSpec.quizTimeBonusSec, pickCurriculumQuestion]);

  const handlePaldaChoice = (optIdx: number) => {
    if (!paldaBattle || !paldaQuestion || paldaBattle.status !== 'active') return;
    const elapsedSec = (Date.now() - paldaStartMsRef.current) / 1000;
    const isCorrect = paldaQuestion.correctOptionIndices.includes(optIdx);
    audioRef.current?.playSfx(isCorrect ? 'hit' : 'wrong');
    const updated = applyPaldaAnswer(paldaBattle, isCorrect, elapsedSec);
    setPaldaBattle(updated);

    if (updated.status === 'active') {
      setPaldaQuestion(pickCurriculumQuestion(updated.rival.difficulty, undefined, [paldaQuestion.id]));
      setPaldaTimerSec(20 + avatarSpec.quizTimeBonusSec);
      paldaStartMsRef.current = Date.now();
    } else if (updated.status === 'player-won') {
      audioRef.current?.playSfx('victory');
    } else {
      setEmpire((prev) => resolvePaldaOutcome(prev, updated.rival, 'defeat'));
      showToast('Defeated in Palda Debate! Territory reset to 10 sq. ft. starter plot.');
    }
  };

  const handlePaldaPostVictory = (choice: 'annex' | 'ally') => {
    if (!paldaBattle) return;
    const rival = paldaBattle.rival;
    setEmpire((prev) => resolvePaldaOutcome(prev, rival, choice));
    const isHardRival = rival.difficulty === 'Hard' || rival.difficulty === 'Very Hard';
    const scholarBonusMult = empire.avatarId === 'bookbot-scholar' && isHardRival ? 1.35 : 1;
    recordArenaGameResult({
      gameName: '3D Empire Builder — Palda War',
      subject: 'speedArena',
      score: rival.areaSqFt * 10,
      accuracyRatio:
        paldaBattle.playerHits / Math.max(1, paldaBattle.playerHits + paldaBattle.rivalHits),
      maxCombo: paldaBattle.playerHits,
      xpEarned: Math.round(220 * scholarBonusMult),
    });
    triggerPrepsBotVictory({
      title: choice === 'annex' ? `${rival.name} Annexed!` : `${rival.name} Allied!`,
      subtitle:
        choice === 'annex'
          ? `+${rival.areaSqFt} sq. ft. added to your PrepsKM Empire!`
          : `Connected Allied Empire rendered adjacent to your borders!`,
      badge: choice === 'annex' ? 'HADAP LO' : 'DOSTI ALLY',
    });
    setPaldaBattle(null);
    setPaldaQuestion(null);
    setWarModalOpen(false);
  };

  const handleToggleStageMusic = (track: AssemblyMusicTrack) => {
    setEmpire((prev) => {
      const samePlaying = prev.stageMusicPlaying && prev.musicTrack === track;
      const nextPlaying = !samePlaying;
      if (nextPlaying) {
        audioRef.current?.startStageMusic(track);
        showToast(`Royal Assembly Stage playing: ${track.replace('-', ' ').toUpperCase()}`);
      } else {
        audioRef.current?.stopStageMusic();
      }
      return { ...prev, musicTrack: track, stageMusicPlaying: nextPlaying };
    });
  };

  const handleUpgradeWeapon = () => {
    const res = upgradeEmpireWeapon(empireRef.current);
    if (res.error || !res.upgradedTo) {
      showToast(res.error ?? 'Unable to upgrade weapon.');
      return;
    }
    audioRef.current?.playSfx('victory');
    setEmpire(res.next);
    showToast(`Weapon Upgraded to ${res.upgradedTo.name}!`);
  };

  const handleUpdateCurriculum = (next: CurriculumSettings) => {
    setCurriculum(next);
    saveCurriculumSettings(next);
    showToast(
      next.selectedChapterIds.length === 0
        ? 'Curriculum set to All Chapters'
        : `Tailored to ${next.selectedChapterIds.length} selected chapter(s)`
    );
  };

  // Sync dynamic structures, 3D construction plots, defeated Zone Bosses, vehicles, Senapati
  useEffect(() => {
    const world = worldRef.current;
    if (!world) return;
    syncEmpireStructuresInWorld(world, {
      housesBuilt: empire.housesBuilt,
      watchtowersBuilt: empire.watchtowersBuilt,
      wallsBuilt: empire.wallsBuilt,
      alliedEmpires: empire.alliedEmpires,
      activeConstructions: empire.activeConstructions ?? [],
      defeatedBossIds: empire.defeatedBossIds ?? [],
    });
    world.gaadiGroup.visible = empire.hasGaadi;
    world.ghodaGaadiGroup.visible = empire.hasGhodaGaadi;
    world.senapatiGroup.visible = empire.hasSenapati;
  }, [
    empire.housesBuilt,
    empire.watchtowersBuilt,
    empire.wallsBuilt,
    empire.alliedEmpires,
    empire.activeConstructions,
    empire.defeatedBossIds,
    empire.hasGaadi,
    empire.hasGhodaGaadi,
    empire.hasSenapati,
    phase,
  ]);

  // Mount Three.js WebGL Engine ONCE when entering 'playing' phase
  useEffect(() => {
    if (phase !== 'playing') return;
    const container = mountRef.current;
    if (!container) return;

    const probeCanvas = document.createElement('canvas');
    const probeGl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    let isSoftwareGl = false;
    if (probeGl) {
      const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
      const rendererStr = dbg
        ? String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '')
        : '';
      isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererStr);
    }

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth || 960, container.clientHeight || 540);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#7dd3fc');
    scene.fog = new THREE.Fog('#bae6fd', 78, 205);
    sceneRef.current = scene;

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    const hemi = new THREE.HemisphereLight('#f0f9ff', '#365314', 0.9);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight('#fffbeb', 1.35);
    sun.position.set(45, 70, 35);
    scene.add(sun);

    const camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || 960) / (container.clientHeight || 540),
      0.2,
      280
    );
    camera.position.set(0, 6.2, 23.5);
    camera.lookAt(0, 2.2, 0);

    const baseSpec = getRobotAvatarSpec(empireRef.current.avatarId);
    const effColors = getEffectiveAvatarColors(
      empireRef.current.avatarId,
      empireRef.current.paintPresetId
    );
    const world = buildEmpireWorld(
      scene,
      {
        ...baseSpec,
        primaryColor: effColors.primaryColor,
        accentColor: effColors.accentColor,
        visorColor: effColors.visorColor,
      },
      empireRef.current.playerNameTag
    );
    world.playerGroup.rotation.y = Math.PI;
    worldRef.current = world;
    syncEmpireStructuresInWorld(world, {
      housesBuilt: empireRef.current.housesBuilt,
      watchtowersBuilt: empireRef.current.watchtowersBuilt,
      wallsBuilt: empireRef.current.wallsBuilt,
      alliedEmpires: empireRef.current.alliedEmpires,
      activeConstructions: empireRef.current.activeConstructions ?? [],
      defeatedBossIds: empireRef.current.defeatedBossIds ?? [],
    });
    world.gaadiGroup.visible = empireRef.current.hasGaadi;
    world.ghodaGaadiGroup.visible = empireRef.current.hasGhodaGaadi;
    world.senapatiGroup.visible = empireRef.current.hasSenapati;

    // Keyboard & Pointer Controls
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const k = e.key.toLowerCase();
      keysRef.current[k] = true;
      if (k === 'v') setCameraMode((m) => (m === '3p' ? '1p' : '3p'));
      else if (k === 'q') setScopeZoom((z) => !z);
      else if (k === 'm') setFullMapOpen((o) => !o);
      else if (k === 'f') fireCyberBlaster();
      else if (k === 'e') setStudyTvOpen((o) => !o);
      else if (k === 'b') handleStartHouseConstruction();
      else if (k === ' ' && groundedRef.current) {
        playerVelYRef.current = 11.5;
        groundedRef.current = false;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current[e.key.toLowerCase()] = false;
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.button === 2) {
        setScopeZoom((z) => !z);
        return;
      }
      draggingRef.current = true;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
      yawRef.current -= dx * 0.0065;
      pitchRef.current = Math.max(-0.35, Math.min(0.85, pitchRef.current + dy * 0.005));
    };
    const onPointerUp = () => {
      draggingRef.current = false;
    };
    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const dom = renderer.domElement;
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('contextmenu', onContextMenu);

    const onResize = () => {
      if (!container) return;
      const w = Math.max(320, container.clientWidth || window.innerWidth);
      const h = Math.max(240, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);
    window.addEventListener('resize', onResize);

    const moveVec = new THREE.Vector3();
    const camTarget = new THREE.Vector3();
    const camDesired = new THREE.Vector3();

    let disposed = false;
    let lastTs = performance.now();
    let timerId = 0;
    let rafId = 0;
    let lastBossCheckTs = 0;

    const gl = renderer.getContext();
    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      if (!isSoftwareGl) {
        rafId = window.requestAnimationFrame(cb);
        return;
      }
      const gl2 = gl as WebGL2RenderingContext;
      if (typeof gl2.fenceSync === 'function') {
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl2.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl2.deleteSync(sync);
            return;
          }
          if (!sync || gl2.clientWaitSync(sync, 0, 0) !== gl2.TIMEOUT_EXPIRED) {
            if (sync) gl2.deleteSync(sync);
            timerId = window.setTimeout(cb, 80);
          } else {
            timerId = window.setTimeout(poll, 16);
          }
        };
        timerId = window.setTimeout(poll, 16);
      } else {
        timerId = window.setTimeout(cb, 90);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const spec = getRobotAvatarSpec(empireRef.current.avatarId);
      const speedBase =
        drivingModeRef.current === 'gaadi'
          ? 24
          : drivingModeRef.current === 'ghoda'
            ? 17
            : 12.5;
      const speed = speedBase * spec.moveSpeedMultiplier;

      // Combine Keyboard WASD/Arrows + Analog Virtual Joystick seamlessly
      const keyForward =
        (keysRef.current['w'] || keysRef.current['arrowup'] ? 1 : 0) -
        (keysRef.current['s'] || keysRef.current['arrowdown'] ? 1 : 0);
      const keyStrafe =
        (keysRef.current['d'] || keysRef.current['arrowright'] ? 1 : 0) -
        (keysRef.current['a'] || keysRef.current['arrowleft'] ? 1 : 0);

      const joy = joystickRef.current;
      const forward = Math.max(-1, Math.min(1, keyForward - joy.y));
      const strafe = Math.max(-1, Math.min(1, keyStrafe + joy.x));

      moveVec.set(0, 0, 0);
      if (Math.abs(forward) > 0.04 || Math.abs(strafe) > 0.04) {
        const sinY = Math.sin(yawRef.current);
        const cosY = Math.cos(yawRef.current);
        moveVec.x = (-sinY * forward + cosY * strafe) * speed * dt;
        moveVec.z = (-cosY * forward - sinY * strafe) * speed * dt;
        world.playerGroup.position.x = Math.max(-96, Math.min(96, world.playerGroup.position.x + moveVec.x));
        world.playerGroup.position.z = Math.max(-96, Math.min(96, world.playerGroup.position.z + moveVec.z));
        world.playerGroup.rotation.y = Math.atan2(moveVec.x, moveVec.z);
      }

      if (!groundedRef.current || world.playerGroup.position.y > 0) {
        playerVelYRef.current -= 28 * dt;
        world.playerGroup.position.y += playerVelYRef.current * dt;
        if (world.playerGroup.position.y <= 0) {
          world.playerGroup.position.y = 0;
          playerVelYRef.current = 0;
          groundedRef.current = true;
        }
      }

      if (drivingModeRef.current === 'gaadi' && world.gaadiGroup.visible) {
        world.gaadiGroup.position.set(world.playerGroup.position.x, 0, world.playerGroup.position.z);
        world.gaadiGroup.rotation.y = world.playerGroup.rotation.y;
      } else if (drivingModeRef.current === 'ghoda' && world.ghodaGaadiGroup.visible) {
        world.ghodaGaadiGroup.position.set(world.playerGroup.position.x, 0, world.playerGroup.position.z);
        world.ghodaGaadiGroup.rotation.y = world.playerGroup.rotation.y;
      }

      if (world.senapatiGroup.visible) {
        world.senapatiGroup.position.x +=
          (world.playerGroup.position.x - 3.2 - world.senapatiGroup.position.x) * dt * 2.5;
        world.senapatiGroup.position.z +=
          (world.playerGroup.position.z + 2.5 - world.senapatiGroup.position.z) * dt * 2.5;
      }

      const tSec = now * 0.001;
      for (const d of world.dummies) {
        d.mesh.position.y = 2.6 + Math.sin(tSec * 2.4 + d.phase) * 0.45;
        d.mesh.rotation.y = tSec * 1.1;
      }

      // Animate towering Zone AI Bosses (hover/pulse + face player)
      for (const b of world.bosses) {
        if (!b.mesh.visible) continue;
        b.mesh.position.y = Math.sin(tSec * 1.8) * 0.25;
        b.mesh.lookAt(world.playerGroup.position.x, b.mesh.position.y, world.playerGroup.position.z);
      }

      // Throttled proximity check for nearby Zone AI Boss prompt
      if (now - lastBossCheckTs > 400) {
        lastBossCheckTs = now;
        const close = world.bosses.find(
          (b) =>
            b.mesh.visible &&
            b.mesh.position.distanceTo(world.playerGroup.position) < 20
        );
        setNearbyBoss(close ? close.spec : null);
      }

      const musicOn = empireRef.current.stageMusicPlaying;
      world.spotlights[0].intensity = musicOn ? 2.5 + Math.sin(tSec * 8) * 1.5 : 0;
      world.spotlights[1].intensity = musicOn ? 2.5 + Math.cos(tSec * 8) * 1.5 : 0;
      for (const v of world.villagers) {
        v.mesh.position.x = v.homeX + Math.sin(tSec * 0.7 + v.phase) * 2.6;
        v.mesh.position.y = musicOn ? Math.abs(Math.sin(tSec * 7 + v.phase)) * 0.85 : 0;
        v.mesh.rotation.y = musicOn ? tSec * 4 + v.phase : Math.sin(tSec + v.phase);
      }

      for (const g of world.guards) {
        g.angle += dt * 0.25;
        g.mesh.position.set(Math.cos(g.angle) * g.radius, 0, Math.sin(g.angle) * g.radius);
        g.mesh.rotation.y = -g.angle;
        g.cooldown = Math.max(0, g.cooldown - dt);
        if (g.cooldown <= 0) {
          const target = world.raiders.find(
            (r) => r.alive && r.mesh.position.distanceTo(g.mesh.position) < 28
          );
          if (target) {
            g.cooldown = 1.3;
            const bMesh = new THREE.Mesh(
              new THREE.BoxGeometry(0.14, 0.14, 1.1),
              new THREE.MeshStandardMaterial({
                color: '#38bdf8',
                emissive: '#38bdf8',
                emissiveIntensity: 1,
              })
            );
            bMesh.position.copy(g.mesh.position).add(new THREE.Vector3(0, 1.5, 0));
            const bDir = target.mesh.position.clone().sub(g.mesh.position).normalize();
            bMesh.lookAt(target.mesh.position);
            scene.add(bMesh);
            boltsRef.current.push({
              mesh: bMesh,
              vel: bDir.multiplyScalar(42),
              ttl: 1.0,
              fromPlayer: false,
            });
          }
        }
      }

      for (const r of world.raiders) {
        if (!r.alive) continue;
        const toCenter = new THREE.Vector3(-r.mesh.position.x, 0, -r.mesh.position.z);
        const dist = toCenter.length();
        if (dist > 18) {
          toCenter.normalize();
          r.mesh.position.addScaledVector(toCenter, r.speed * dt);
          r.mesh.rotation.y = Math.atan2(toCenter.x, toCenter.z);
        }
      }

      // Laser Bolt Collisions (Raiders, Dummies, AND Zone AI Bosses)
      const curWeapon = getWeaponTierSpec(empireRef.current.weaponTier ?? 1);
      const blasterPrecision = getRobotAvatarSpec(empireRef.current.avatarId).blasterPrecisionBonus;
      const hitRadius = 1.8 + blasterPrecision * 1.4 + curWeapon.hitRadiusBonus;
      const boltDamage = Math.round(curWeapon.damage * (1 + blasterPrecision));

      const nextBolts: LaserBoltEntity[] = [];
      for (const b of boltsRef.current) {
        b.ttl -= dt;
        b.mesh.position.addScaledVector(b.vel, dt);
        let hit = false;

        for (const r of world.raiders) {
          if (!r.alive) continue;
          if (b.mesh.position.distanceTo(r.mesh.position.clone().setY(1.4)) < hitRadius) {
            r.hp -= boltDamage;
            hit = true;
            if (b.fromPlayer) audioRef.current?.playSfx('hit');
            if (r.hp <= 0) {
              const ang = Math.random() * Math.PI * 2;
              r.mesh.position.set(Math.cos(ang) * 58, 0, Math.sin(ang) * 58);
              r.hp = r.maxHp;
              if (b.fromPlayer) {
                setEmpire((prev) => ({
                  ...prev,
                  coins: prev.coins + 25,
                  raidersDefeated: prev.raidersDefeated + 1,
                }));
              }
            }
            break;
          }
        }

        // Zone AI Boss hit detection
        if (!hit && b.fromPlayer) {
          for (const bossEntity of world.bosses) {
            if (!bossEntity.mesh.visible) continue;
            if (b.mesh.position.distanceTo(bossEntity.mesh.position.clone().setY(3.2)) < hitRadius + 1.8) {
              hit = true;
              audioRef.current?.playSfx('hit');
              bossEntity.hp = Math.max(0, bossEntity.hp - boltDamage);
              if (bossEntity.hp <= 0) {
                bossEntity.hp = bossEntity.maxHp;
                const { next, firstTimeUnlock } = applyZoneBossDefeat(
                  empireRef.current,
                  bossEntity.spec
                );
                setEmpire(next);
                audioRef.current?.playSfx('victory');
                showToast(
                  firstTimeUnlock
                    ? `${bossEntity.spec.name} Defeated! Unlocked ${bossEntity.spec.unlocksZone}`
                    : `${bossEntity.spec.name} Defeated!`
                );
              }
              break;
            }
          }
        }

        if (!hit && b.fromPlayer) {
          for (const d of world.dummies) {
            if (b.mesh.position.distanceTo(d.mesh.position) < 1.6) {
              hit = true;
              audioRef.current?.playSfx('hit');
              setEmpire((prev) => ({ ...prev, coins: prev.coins + 10 }));
              break;
            }
          }
        }

        if (hit || b.ttl <= 0) {
          scene.remove(b.mesh);
          b.mesh.geometry.dispose();
        } else {
          nextBolts.push(b);
        }
      }
      boltsRef.current = nextBolts;

      // Camera 1P / 3P + Sniper Scope FOV Zoom
      const targetFov = scopeZoomRef.current ? 24 : 62;
      if (Math.abs(camera.fov - targetFov) > 0.2) {
        camera.fov += (targetFov - camera.fov) * 0.22;
        camera.updateProjectionMatrix();
      }

      const px = world.playerGroup.position.x;
      const py = world.playerGroup.position.y;
      const pz = world.playerGroup.position.z;

      if (cameraModeRef.current === '1p' || scopeZoomRef.current) {
        world.playerGroup.visible = false;
        camera.position.set(px, py + 2.2, pz);
        camTarget.set(
          px - Math.sin(yawRef.current) * 14,
          py + 2.2 - Math.sin(pitchRef.current) * 10,
          pz - Math.cos(yawRef.current) * 14
        );
        camera.lookAt(camTarget);
      } else {
        world.playerGroup.visible = true;
        const dist = drivingModeRef.current !== 'foot' ? 13 : 9.5;
        camDesired.set(
          px + Math.sin(yawRef.current) * dist * Math.cos(pitchRef.current),
          py + 3.2 + Math.sin(pitchRef.current) * dist,
          pz + Math.cos(yawRef.current) * dist * Math.cos(pitchRef.current)
        );
        camera.position.lerp(camDesired, 0.18);
        camTarget.set(px, py + 1.8, pz);
        camera.lookAt(camTarget);
      }

      renderer.render(scene, camera);

      // Update Live Corner Minimap Radar (including Bosses & Active Construction Plots)
      const mini = minimapRef.current;
      if (mini) {
        const mctx = mini.getContext('2d');
        if (mctx) {
          const S = mini.width;
          const mapScale = S / 160;
          const toM = (v: number) => S / 2 + v * mapScale;

          mctx.fillStyle = '#07111f';
          mctx.fillRect(0, 0, S, S);
          mctx.fillStyle = '#334155';
          mctx.fillRect(S / 2 - 3, 0, 6, S);
          mctx.fillRect(0, S / 2 - 3, S, 6);
          mctx.fillStyle = '#0284c7';
          mctx.fillRect(0, toM(58) - 3, S, 6);
          mctx.fillStyle = '#fbbf24';
          mctx.fillRect(toM(-10), toM(-42), 20 * mapScale, 16 * mapScale);

          // Active construction plots (Yellow)
          mctx.fillStyle = '#facc15';
          for (const plot of empireRef.current.activeConstructions ?? []) {
            mctx.fillRect(toM(plot.x) - 3, toM(plot.z) - 3, 6, 6);
          }

          // Zone Bosses (Magenta/Cyan pulsing dots)
          for (const b of world.bosses) {
            if (!b.mesh.visible) continue;
            mctx.fillStyle = b.spec.accentHex;
            mctx.beginPath();
            mctx.arc(toM(b.spec.worldX), toM(b.spec.worldZ), 4.2, 0, Math.PI * 2);
            mctx.fill();
          }

          // Raiders (Red)
          mctx.fillStyle = '#ef4444';
          for (const r of world.raiders) {
            mctx.beginPath();
            mctx.arc(toM(r.mesh.position.x), toM(r.mesh.position.z), 2.5, 0, Math.PI * 2);
            mctx.fill();
          }

          // Player Dot (Acid Lime)
          mctx.fillStyle = '#C6FF00';
          mctx.beginPath();
          mctx.arc(toM(px), toM(pz), 4, 0, Math.PI * 2);
          mctx.fill();
        }
      }

      afterDraw(tick);
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('contextmenu', onContextMenu);
      resizeObserver.disconnect();
      window.removeEventListener('resize', onResize);
      pmrem.dispose();
      renderer.dispose();
    };
  }, [phase, fireCyberBlaster, handleStartHouseConstruction, showToast]);

  // ==========================================
  // PRE-START AVATAR SELECTION (CUSTOM BOT PORTRAITS)
  // ==========================================
  if (phase === 'title') {
    return (
      <div className="min-h-[82vh] rounded-3xl bg-[#070B16] border border-slate-800 p-5 sm:p-8 text-slate-100">
        <div className="flex items-center justify-between gap-3 mb-6">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs font-bold hover:bg-slate-800 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Apex Arena
          </button>
          <span className="text-xs font-mono uppercase tracking-widest text-[#22D3EE]">
            3D Open-World Empire · Auto-Landscape
          </span>
        </div>

        <div className="max-w-6xl mx-auto space-y-6">
          <div className="text-center">
            <h2 className="font-display text-3xl sm:text-4xl font-bold text-white">
              Choose Your PrepsKM Robot Hero
            </h2>
            <p className="text-sm text-slate-400 mt-2 max-w-2xl mx-auto">
              Build 3D houses with live countdowns &amp; <strong className="text-[#F97316]">Quiz Speed-Ups</strong>, watch <strong className="text-[#22D3EE]">Study TV</strong> video lessons, defeat frontier <strong className="text-[#C6FF00]">AI Bosses</strong>, and play Bubble Formula right inside your realm.
            </p>
          </div>

          {/* 5 Custom High-Res Robot Character Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            {ROBOT_AVATARS.map((av, idx) => {
              const selected = empire.avatarId === av.id;
              const motionClasses = [
                'bot-motion-prepsbot',
                'bot-motion-mentor',
                'bot-motion-tutor',
                'bot-motion-analytics',
                'prepsbot-float',
              ];
              return (
                <button
                  key={av.id}
                  type="button"
                  data-testid={`avatar-card-${av.id}`}
                  onClick={() => setEmpire((prev) => ({ ...prev, avatarId: av.id as RobotAvatarId }))}
                  className={`group p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                    selected
                      ? 'bg-[#0F1B33] border-[#C6FF00] ring-2 ring-[#C6FF00]/35 shadow-[0_0_24px_rgba(198,255,0,0.14)]'
                      : 'bg-[#0B1222] border-slate-800 hover:border-[#22D3EE]/50'
                  }`}
                >
                  <div>
                    <div className="relative flex justify-center mb-3.5 pt-1 h-32 items-center">
                      <img
                        src={av.avatarImage}
                        alt={av.name}
                        draggable={false}
                        className={`w-32 h-32 object-contain select-none transition-transform duration-300 group-hover:scale-110 ${motionClasses[idx % motionClasses.length]}`}
                        style={{
                          filter: selected
                            ? `drop-shadow(0 12px 22px ${av.accentColor}66)`
                            : 'drop-shadow(0 10px 18px rgba(0, 212, 255, 0.25))',
                        }}
                      />
                    </div>
                    <div className="font-display font-bold text-sm text-white text-center">{av.name}</div>
                    <div className="text-[11px] font-mono text-[#22D3EE] text-center">{av.roleTitle}</div>
                    <p className="text-[11px] text-slate-400 mt-2 leading-snug text-center">{av.perkSummary}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Customizable 3D Floating Name Tag + Launch CTA */}
          <div className="max-w-xl mx-auto p-5 rounded-2xl bg-[#0D1629] border border-slate-800 space-y-4">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <div className="flex-1">
                <label className="block text-xs font-semibold text-slate-400 mb-1">
                  3D Floating Name Tag
                </label>
                <input
                  data-testid="empire-nametag-input"
                  type="text"
                  maxLength={18}
                  value={empire.playerNameTag}
                  onChange={(e) =>
                    setEmpire((prev) => ({ ...prev, playerNameTag: e.target.value }))
                  }
                  placeholder={profile?.displayName || 'PrepsKM'}
                  className="w-full rounded-xl bg-slate-950 border border-slate-700 px-3.5 py-2.5 text-sm font-bold text-white"
                />
              </div>
              <div className="sm:pt-5">
                <button
                  type="button"
                  data-start="true"
                  data-testid="enter-empire-3d-btn"
                  onClick={() => setPhase('playing')}
                  className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white font-black text-sm inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg"
                >
                  <Play className="w-4 h-4 fill-current" />
                  Enter 3D Empire ({empire.areaSqFt} ft²)
                </button>
              </div>
            </div>
            <div className="flex flex-wrap justify-between gap-2 text-[11px] text-slate-400 font-mono">
              <span>Touch Joystick / WASD · AIM · FIRE · JUMP</span>
              <span>Single Menu Button for Build, Study TV, Bosses &amp; Chapters</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const activePlot = (empire.activeConstructions ?? [])[0] ?? null;

  // ==========================================
  // LIVE 3D OPEN-WORLD VIEWPORT — MINIMALIST HUD
  // ==========================================
  return (
    <ApexFullscreenShell
      gameTitle="3D Study Empire Builder"
      accentHex="#22D3EE"
      audioEnabled={sfxEnabled}
      onToggleAudio={() => setSfxEnabled((s) => !s)}
      controlsHelp={EMPIRE_CONTROLS_HELP}
      externalPaused={isPaused}
      onPauseChange={setIsPaused}
      onFlushSave={() => saveEmpireProgress(userScope, empireRef.current)}
      onExit={() => {
        audioRef.current?.stopStageMusic();
        setPhase('title');
      }}
      hideFloatingPauseButton
      enforceLandscape
    >
      <div className="relative flex-1 w-full h-full min-h-0 bg-[#050811] overflow-hidden text-slate-100 select-none">
        {/* Full-Screen 3D WebGL Canvas (100% edge-to-edge, zero cluttered top/bottom bars) */}
        <div ref={mountRef} className="absolute inset-0 w-full h-full bg-sky-300" />

        {/* Single Floating Top-Left Menu Button */}
        <button
          type="button"
          data-testid="empire-menu-btn"
          onClick={() => setMenuDrawerOpen(true)}
          className="absolute top-3 left-3 z-20 min-h-[44px] px-4 py-2 rounded-2xl bg-[#091224]/92 hover:bg-[#11203D] border border-[#22D3EE]/50 text-white text-xs font-black inline-flex items-center gap-2 shadow-xl cursor-pointer"
        >
          <Menu className="w-4 h-4 text-[#22D3EE]" />
          <span>Menu</span>
          <span className="font-mono text-[#C6FF00] pl-1 border-l border-white/15 tabular-nums">
            {empire.coins}c
          </span>
        </button>

        {/* Active 3D House Construction Countdown + 1-Tap Quiz Speed-Up Pill */}
        {activePlot && (
          <div
            data-testid="active-construction-hud"
            className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-[#091224]/95 border border-amber-400/60 shadow-2xl"
          >
            <div className="text-left">
              <div className="text-[10px] font-mono uppercase tracking-wider text-amber-300">
                {activePlot.label}
              </div>
              <div className="font-mono text-xs font-black text-white tabular-nums">
                {Math.ceil(activePlot.remainingSec)}s remaining
              </div>
            </div>
            <button
              type="button"
              data-testid="hud-speedup-quiz-btn"
              onClick={() => handleTriggerSpeedUpQuiz(activePlot.id)}
              className="px-3 py-1.5 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-black inline-flex items-center gap-1 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5" />
              Quiz Speed-Up
            </button>
          </div>
        )}

        {/* Proximity Zone Boss Challenge Prompt */}
        {nearbyBoss && !bossBattle && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-20">
            <button
              type="button"
              onClick={() => handleChallengeBoss(nearbyBoss)}
              className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 border border-rose-300/60 text-white text-xs font-black inline-flex items-center gap-2 shadow-xl cursor-pointer"
            >
              <Flame className="w-4 h-4" />
              Battle {nearbyBoss.name} (+{nearbyBoss.rewardCoins}c)
            </button>
          </div>
        )}

        {/* Sniper Scope Reticle Overlay */}
        {scopeZoom && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center border-[32px] border-black/80">
            <div className="w-44 h-44 rounded-full border-2 border-rose-500/90 relative flex items-center justify-center">
              <div className="w-full h-0.5 bg-rose-500/70 absolute" />
              <div className="h-full w-0.5 bg-rose-500/70 absolute" />
              <div className="w-2.5 h-2.5 rounded-full bg-[#C6FF00]" />
            </div>
          </div>
        )}

        {/* Clickable Live Corner Minimap Radar */}
        <button
          type="button"
          onClick={() => setFullMapOpen(true)}
          title="Open Territory Map (M)"
          className="absolute top-3 right-3 z-20 rounded-xl border-2 border-slate-700 hover:border-[#22D3EE] bg-[#07111f] p-1 shadow-xl cursor-pointer transition-colors"
        >
          <canvas ref={minimapRef} width={96} height={96} className="block rounded-lg" />
          <div className="text-[9px] font-mono text-center text-slate-400 mt-0.5 truncate max-w-[96px]">
            {empire.areaSqFt} ft²
          </div>
        </button>

        {/* Floating Toast Notification */}
        {toast && (
          <div className="pointer-events-none absolute bottom-28 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-xl bg-[#070B14]/95 border border-[#C6FF00]/65 text-xs font-bold text-[#C6FF00] shadow-xl max-w-[88vw] text-center">
            {toast}
          </div>
        )}

        {/* Bottom-Left: Tactile Analog Virtual Movement Joystick */}
        <div className="absolute bottom-4 left-4 z-20">
          <VirtualJoystick
            size={112}
            onChange={(vec) => {
              joystickRef.current = vec;
            }}
          />
        </div>

        {/* Bottom-Right: Intuitive Aim, Fire & Jump Touch Controls */}
        <div className="absolute bottom-4 right-4 z-20 flex items-end gap-2.5">
          <button
            type="button"
            data-testid="touch-aim-btn"
            onClick={() => setScopeZoom((z) => !z)}
            aria-label="Toggle Aim Scope"
            className={`w-14 h-14 rounded-full border-2 font-black text-[11px] flex flex-col items-center justify-center gap-0.5 shadow-xl cursor-pointer transition ${
              scopeZoom
                ? 'bg-rose-600 border-rose-300 text-white'
                : 'bg-[#091224]/92 border-[#22D3EE]/55 text-[#22D3EE]'
            }`}
          >
            <Crosshair className="w-4 h-4" />
            <span>AIM</span>
          </button>

          <button
            type="button"
            data-testid="touch-jump-btn"
            onClick={triggerJump}
            aria-label="Jump"
            className="w-14 h-14 rounded-full bg-[#091224]/92 border-2 border-white/30 hover:border-white text-white font-black text-[11px] flex flex-col items-center justify-center gap-0.5 shadow-xl cursor-pointer"
          >
            <ArrowUp className="w-4 h-4" />
            <span>JUMP</span>
          </button>

          <button
            type="button"
            data-testid="touch-fire-btn"
            onClick={fireCyberBlaster}
            aria-label={`Fire ${weaponSpec.name}`}
            className="w-16 h-16 rounded-full bg-[#F97316] hover:bg-[#EA580C] active:scale-95 border-2 border-amber-200 text-white font-black text-xs flex flex-col items-center justify-center shadow-[0_0_24px_rgba(249,115,22,0.5)] cursor-pointer transition-transform"
          >
            <span>FIRE</span>
            <span className="text-[9px] font-mono opacity-90">Mk{weaponSpec.tier}</span>
          </button>
        </div>

        {/* Comprehensive Slide-Out Command Drawer */}
        <EmpireMenuDrawer
          open={menuDrawerOpen}
          onClose={() => setMenuDrawerOpen(false)}
          empire={empire}
          cameraMode={cameraMode}
          drivingMode={drivingMode}
          sfxEnabled={sfxEnabled}
          curriculum={curriculum}
          onToggleCamera={() => setCameraMode((m) => (m === '3p' ? '1p' : '3p'))}
          onToggleSfx={() => setSfxEnabled((s) => !s)}
          onOpenFullMap={() => setFullMapOpen(true)}
          onOpenStudyTv={() => setStudyTvOpen(true)}
          onOpenPaldaWar={() => setWarModalOpen(true)}
          onOpenBubbleGame={() => setBubbleGameOpen(true)}
          onOpenMusic={() => setMusicMenuOpen((o) => !o)}
          onStartHouseConstruction={handleStartHouseConstruction}
          onTriggerSpeedUpQuiz={handleTriggerSpeedUpQuiz}
          onOpenQuizAction={openQuizGate}
          onToggleVehicle={(kind) => {
            if (kind === 'gaadi') {
              if (empire.hasGaadi) setDrivingMode((d) => (d === 'gaadi' ? 'foot' : 'gaadi'));
              else openQuizGate('summon-gaadi', 'Summon Modern Gaadi');
            } else {
              if (empire.hasGhodaGaadi) setDrivingMode((d) => (d === 'ghoda' ? 'foot' : 'ghoda'));
              else openQuizGate('summon-ghoda-gaadi', 'Summon Royal Ghoda Gaadi');
            }
          }}
          onChallengeBoss={handleChallengeBoss}
          onSelectAvatar={(avatarId) => {
            setEmpire((prev) => ({ ...prev, avatarId }));
            showToast(`Switched hero to ${getRobotAvatarSpec(avatarId).name}`);
          }}
          onSelectPaint={(paintPresetId) => {
            setEmpire((prev) => ({ ...prev, paintPresetId }));
            showToast('Armor finish updated in 3D world!');
          }}
          onUpgradeWeapon={handleUpgradeWeapon}
          onUpdateCurriculum={handleUpdateCurriculum}
          onExitWorld={() => {
            audioRef.current?.stopStageMusic();
            saveEmpireProgress(userScope, empireRef.current);
            setMenuDrawerOpen(false);
            setPhase('title');
          }}
        />

        {/* Royal Assembly Stage Music Popover */}
        {musicMenuOpen && (
          <div className="fixed inset-x-4 bottom-24 z-40 max-w-2xl mx-auto p-3.5 rounded-2xl bg-[#091224] border border-pink-500/45 flex flex-wrap items-center justify-between gap-2 text-xs shadow-2xl">
            <span className="font-bold text-pink-300">Royal Assembly Stage Music:</span>
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'royal-anthem', label: 'Royal Anthem' },
                  { id: 'study-lofi', label: 'Study Lo-Fi' },
                  { id: 'cyber-party', label: 'Cyber Party' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => handleToggleStageMusic(t.id)}
                  className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                    empire.stageMusicPlaying && empire.musicTrack === t.id
                      ? 'bg-pink-500 text-white'
                      : 'bg-slate-800 text-slate-200'
                  }`}
                >
                  {empire.stageMusicPlaying && empire.musicTrack === t.id ? '■ ' : '▶ '}
                  {t.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setMusicMenuOpen(false)}
                className="p-1.5 rounded-lg bg-slate-800 text-slate-300 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Universal Quiz-Gated Action & Construction Speed-Up Modal */}
        {quizModal && (
          <div className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4">
            <div
              data-testid="empire-quiz-modal"
              className="w-full max-w-lg rounded-2xl bg-[#0C1427] border border-[#22D3EE]/55 p-6 space-y-4 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <div className="text-[11px] font-mono text-[#22D3EE]">
                    {quizModal.question.subjectName} · {quizModal.question.chapterName} · {quizModal.question.difficultyTier}
                  </div>
                  <h3 className="font-display font-bold text-lg text-white">{quizModal.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setQuizModal(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-slate-100 leading-relaxed">{quizModal.question.questionText}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {quizModal.question.optionTexts.map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    data-testid={`empire-quiz-opt-${idx}`}
                    onClick={() => handleQuizAnswer(idx)}
                    className="p-3 rounded-xl bg-slate-800 hover:bg-[#22D3EE]/20 border border-slate-700 hover:border-[#22D3EE] text-left text-xs font-semibold cursor-pointer"
                  >
                    {['A', 'B', 'C', 'D'][idx]}. {opt}
                  </button>
                ))}
              </div>
              {quizModal.feedback && (
                <p className="text-xs text-amber-300 bg-amber-950/60 border border-amber-500/30 p-2.5 rounded-lg">
                  {quizModal.feedback}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Zone AI Boss Battle Modal */}
        {bossBattle && (
          <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4">
            <div
              data-testid="zone-boss-modal"
              className="w-full max-w-xl rounded-3xl bg-[#0C1427] border-2 p-6 space-y-4 shadow-2xl"
              style={{ borderColor: bossBattle.boss.accentHex }}
            >
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <div>
                  <div
                    className="text-[11px] font-mono font-bold uppercase"
                    style={{ color: bossBattle.boss.accentHex }}
                  >
                    AI Zone Boss · {bossBattle.boss.zoneName}
                  </div>
                  <h3 className="font-display font-bold text-xl text-white">
                    {bossBattle.boss.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setBossBattle(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Boss HP Bar */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-mono font-bold">
                  <span className="text-rose-400">BOSS HP</span>
                  <span className="text-white tabular-nums">
                    {bossBattle.hp} / {bossBattle.maxHp}
                  </span>
                </div>
                <div className="h-3.5 rounded-full bg-slate-900 border border-white/10 overflow-hidden">
                  <div
                    className="h-full transition-all duration-300"
                    style={{
                      width: `${Math.round((bossBattle.hp / bossBattle.maxHp) * 100)}%`,
                      backgroundColor: bossBattle.boss.accentHex,
                    }}
                  />
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-[#070D1B] border border-white/10">
                <div className="text-[11px] font-mono text-slate-400 mb-1">
                  Answer accurately to unleash {weaponSpec.name} Overload Strike!
                </div>
                <p className="text-sm font-semibold text-white">{bossBattle.question.questionText}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {bossBattle.question.optionTexts.map((opt, idx) => (
                  <button
                    key={idx}
                    type="button"
                    data-testid={`boss-opt-${idx}`}
                    onClick={() => handleBossStrikeAnswer(idx)}
                    className="p-3 rounded-xl bg-slate-800 hover:bg-[#F97316]/25 border border-slate-700 hover:border-[#F97316] text-left text-xs font-semibold cursor-pointer"
                  >
                    {['A', 'B', 'C', 'D'][idx]}. {opt}
                  </button>
                ))}
              </div>

              {bossBattle.feedback && (
                <p className="text-xs text-[#22D3EE] bg-[#071426] border border-[#22D3EE]/35 p-2.5 rounded-xl">
                  {bossBattle.feedback}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Interactive In-Game Study TV Video Lesson Player */}
        {studyTvOpen && (
          <StudyTvPlayerModal
            onClose={() => setStudyTvOpen(false)}
            availableMaterialTitle={materials[0]?.title}
            onCompleteLessonReward={(coins) => {
              setEmpire((prev) => ({ ...prev, coins: prev.coins + coins }));
              showToast(`Study TV Lesson Completed! +${coins} Empire Coins`);
            }}
          />
        )}

        {/* Embedded Bubble Formula Mini-Game (Syncs Coins Back Into Empire!) */}
        {bubbleGameOpen && (
          <BubbleFormulaGame
            onBack={() => setBubbleGameOpen(false)}
            onEarnEmpireCoins={(coins, rankTitle) => {
              setEmpire((prev) => ({ ...prev, coins: prev.coins + coins }));
              showToast(`Bubble Formula (${rankTitle}): +${coins} Empire Coins!`);
            }}
          />
        )}

        {/* Full-Map Territory & Zone Overview Modal */}
        {fullMapOpen && (
          <div className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4">
            <div className="w-full max-w-xl rounded-2xl bg-[#0C1427] border border-slate-700 p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-lg text-white">
                  Empire World Map — {empire.areaSqFt.toLocaleString('en-IN')} ft²
                </h3>
                <button
                  type="button"
                  onClick={() => setFullMapOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs font-mono">
                <div className="p-3 rounded-xl bg-slate-950">Houses Built: {empire.housesBuilt}/8</div>
                <div className="p-3 rounded-xl bg-slate-950">Watchtowers: {empire.watchtowersBuilt}/4</div>
                <div className="p-3 rounded-xl bg-slate-950">Weapon: {weaponSpec.name}</div>
                <div className="p-3 rounded-xl bg-slate-950">
                  Bosses Cleared: {(empire.defeatedBossIds ?? []).length}/{ZONE_BOSSES.length}
                </div>
                <div className="p-3 rounded-xl bg-slate-950">
                  Zones: {(empire.unlockedZones ?? ['Starter Village']).length}/4
                </div>
                <div className="p-3 rounded-xl bg-slate-950">Allies: {empire.alliedEmpires.length}</div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(empire.unlockedZones ?? ['Starter Village']).map((zone) => (
                  <span
                    key={zone}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/40 text-[11px] font-bold text-emerald-300"
                  >
                    ✓ {zone}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Tiered Fair Matchmaking & Palda (Tug-of-War) Warfare Modal */}
        {warModalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4">
            <div className="w-full max-w-2xl rounded-3xl bg-[#0C1427] border border-rose-500/45 p-6 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div>
                  <div className="text-[11px] font-mono text-rose-400 uppercase">
                    Tiered Fair Matchmaking · {matchmakingBracket.tierLabel}
                  </div>
                  <h3 className="font-display font-bold text-xl text-white">
                    Palda (Tug-of-War) Kingdom Warfare
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setWarModalOpen(false);
                    setPaldaBattle(null);
                  }}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {!paldaBattle ? (
                <div className="space-y-3">
                  <p className="text-xs text-slate-300">
                    Your Territory: <strong className="text-white">{empire.areaSqFt} sq. ft.</strong>. Challenge a fairly matched rival in a timed Palda Quiz Debate. Win to <strong className="text-rose-400">Annex (Hadap Lo)</strong> or <strong className="text-emerald-400">Spare &amp; Ally (Dosti)</strong>!
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {matchedRivals.map((rival) => (
                      <div
                        key={rival.id}
                        className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex flex-col justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center justify-between">
                            <Flag className="w-4 h-4" style={{ color: rival.bannerColor }} />
                            <span className="text-[11px] font-mono text-amber-300">
                              {rival.areaSqFt} sq. ft.
                            </span>
                          </div>
                          <div className="font-display font-bold text-sm text-white mt-2">
                            {rival.name}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {rival.commanderName} · {rival.difficulty}
                          </div>
                        </div>
                        <button
                          type="button"
                          data-testid={`challenge-rival-${rival.id}`}
                          onClick={() => handleStartPalda(rival)}
                          className="w-full py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black cursor-pointer"
                        >
                          {rival.allied ? 'Spar Ally' : 'Start Palda War'}
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ) : paldaBattle.status === 'active' && paldaQuestion ? (
                <div className="space-y-4">
                  <div>
                    <div className="flex justify-between text-xs font-mono font-bold mb-1.5">
                      <span className="text-rose-400">{paldaBattle.rival.name}</span>
                      <span className="text-amber-300">Timer: {paldaTimerSec}s</span>
                      <span className="text-[#C6FF00]">{empire.playerNameTag}</span>
                    </div>
                    <div className="h-4 rounded-full bg-rose-950 border border-slate-700 overflow-hidden relative">
                      <div
                        className="h-full bg-gradient-to-r from-sky-500 to-[#C6FF00] transition-all duration-300"
                        style={{ width: `${(paldaBattle.balance + 100) / 2}%` }}
                      />
                    </div>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                    <p className="text-sm font-semibold text-white">{paldaQuestion.questionText}</p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {paldaQuestion.optionTexts.map((opt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handlePaldaChoice(idx)}
                        className="p-3 rounded-xl bg-slate-800 hover:bg-[#C6FF00]/20 border border-slate-700 hover:border-[#C6FF00] text-left text-xs font-semibold cursor-pointer"
                      >
                        {['A', 'B', 'C', 'D'][idx]}. {opt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : paldaBattle.status === 'player-won' ? (
                <div className="text-center space-y-4 py-3">
                  <Crown className="w-12 h-12 text-[#C6FF00] mx-auto" />
                  <h4 className="font-display text-2xl font-bold text-white">
                    Palda Victory over {paldaBattle.rival.name}!
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => handlePaldaPostVictory('annex')}
                      className="p-4 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-sm flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-5 h-5" />
                      Annex (Hadap Lo)
                      <span className="text-[11px] font-normal">
                        +{paldaBattle.rival.areaSqFt} sq. ft. &amp; +{paldaBattle.rival.treasuryCoins} Coins
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handlePaldaPostVictory('ally')}
                      className="p-4 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-sm flex flex-col items-center gap-1 cursor-pointer"
                    >
                      <Handshake className="w-5 h-5" />
                      Spare &amp; Ally (Dosti)
                      <span className="text-[11px] font-normal">
                        Render Connected Allied Empire at borders
                      </span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="text-center space-y-4 py-4">
                  <h4 className="font-display text-2xl font-bold text-rose-400">
                    Palda Defeat — Reset to 10 sq. ft.
                  </h4>
                  <button
                    type="button"
                    onClick={() => setPaldaBattle(null)}
                    className="px-5 py-2.5 rounded-xl bg-slate-800 text-white font-bold text-sm cursor-pointer"
                  >
                    Back to Matchmaking
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </ApexFullscreenShell>
  );
}
