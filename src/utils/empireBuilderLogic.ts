import type { DifficultyTier } from './chatHistoryLogic';

export type RobotAvatarId =
  | 'prepsbot-prime'
  | 'astra-bot'
  | 'bookbot-scholar'
  | 'cyber-buddy'
  | 'data-bot';

export interface RobotAvatarSpec {
  id: RobotAvatarId;
  name: string;
  roleTitle: string;
  perkSummary: string;
  avatarImage: string;
  primaryColor: string;
  accentColor: string;
  visorColor: string;
  coinMultiplier: number;
  moveSpeedMultiplier: number;
  quizTimeBonusSec: number;
  blasterPrecisionBonus: number;
  buildCostDiscount: number; // 0 to 0.25
}

export const HOME_SCHOLAR_ROBOT_IMAGE = '/assets/aistudio/IMG_1642_b7c6e9ce.png';

export const ROBOT_AVATARS: RobotAvatarSpec[] = [
  {
    id: 'prepsbot-prime',
    name: 'PrepsBot Prime',
    roleTitle: 'Mascot Commander',
    perkSummary: '+25% Empire Coins on quiz streaks',
    avatarImage: '/assets/aistudio/IMG_1644_501ed773.png',
    primaryColor: '#2563eb',
    accentColor: '#C6FF00',
    visorColor: '#38bdf8',
    coinMultiplier: 1.25,
    moveSpeedMultiplier: 1.0,
    quizTimeBonusSec: 0,
    blasterPrecisionBonus: 0,
    buildCostDiscount: 0,
  },
  {
    id: 'astra-bot',
    name: 'Astra Bot',
    roleTitle: 'Scout & Driver',
    perkSummary: '+25% sprint speed & faster Gaadi / Ghoda Gaadi acceleration',
    avatarImage: '/assets/aistudio/IMG_1639_7f2c6896.png',
    primaryColor: '#7c3aed',
    accentColor: '#f59e0b',
    visorColor: '#e879f9',
    coinMultiplier: 1.0,
    moveSpeedMultiplier: 1.25,
    quizTimeBonusSec: 0,
    blasterPrecisionBonus: 0.05,
    buildCostDiscount: 0,
  },
  {
    id: 'bookbot-scholar',
    name: 'BookBot Scholar',
    roleTitle: 'Grand Strategist',
    perkSummary: '+8s extra battle timer on Hard & Very Hard Palda questions',
    avatarImage: '/assets/aistudio/IMG_1641_61c7e239.png',
    primaryColor: '#059669',
    accentColor: '#fde047',
    visorColor: '#6ee7b7',
    coinMultiplier: 1.1,
    moveSpeedMultiplier: 1.0,
    quizTimeBonusSec: 8,
    blasterPrecisionBonus: 0,
    buildCostDiscount: 0,
  },
  {
    id: 'cyber-buddy',
    name: 'Cyber Buddy',
    roleTitle: 'Sniper Defender',
    perkSummary: '+30% Blaster precision & instant Sniper Scope stabilization',
    avatarImage: '/assets/aistudio/IMG_1638_8542aff2.png',
    primaryColor: '#1d4ed8',
    accentColor: '#f97316',
    visorColor: '#22d3ee',
    coinMultiplier: 1.0,
    moveSpeedMultiplier: 1.05,
    quizTimeBonusSec: 0,
    blasterPrecisionBonus: 0.3,
    buildCostDiscount: 0,
  },
  {
    id: 'data-bot',
    name: 'Data Bot',
    roleTitle: 'Imperial Architect',
    perkSummary: '20% reduced Empire Coin cost for Houses, Walls & Towers',
    avatarImage: '/assets/aistudio/IMG_1619_7c82df4f.png',
    primaryColor: '#0284c7',
    accentColor: '#f97316',
    visorColor: '#fbbf24',
    coinMultiplier: 1.0,
    moveSpeedMultiplier: 1.0,
    quizTimeBonusSec: 0,
    blasterPrecisionBonus: 0,
    buildCostDiscount: 0.2,
  },
];

export interface WeaponTierSpec {
  tier: number;
  name: string;
  upgradeCost: number;
  damage: number;
  boltSpeed: number;
  hitRadiusBonus: number;
  boltHex: string;
}

export const WEAPON_TIERS: WeaponTierSpec[] = [
  { tier: 1, name: 'Mk I Pulse Blaster', upgradeCost: 0, damage: 30, boltSpeed: 58, hitRadiusBonus: 0, boltHex: '#C6FF00' },
  { tier: 2, name: 'Mk II Photon Rifle', upgradeCost: 140, damage: 48, boltSpeed: 68, hitRadiusBonus: 0.35, boltHex: '#22D3EE' },
  { tier: 3, name: 'Mk III Ion Railgun', upgradeCost: 260, damage: 72, boltSpeed: 80, hitRadiusBonus: 0.65, boltHex: '#F97316' },
  { tier: 4, name: 'Mk IV Apex Plasma Cannon', upgradeCost: 420, damage: 110, boltSpeed: 94, hitRadiusBonus: 1.0, boltHex: '#E879F9' },
];

export interface AvatarPaintPreset {
  id: string;
  label: string;
  primaryColor: string;
  accentColor: string;
}

export const AVATAR_PAINT_PRESETS: AvatarPaintPreset[] = [
  { id: 'default', label: 'Signature Finish', primaryColor: '', accentColor: '' },
  { id: 'obsidian-cyan', label: 'Obsidian Cyan', primaryColor: '#0f172a', accentColor: '#22d3ee' },
  { id: 'solar-forge', label: 'Solar Forge', primaryColor: '#c2410c', accentColor: '#facc15' },
  { id: 'emerald-sage', label: 'Emerald Scholar', primaryColor: '#047857', accentColor: '#a3e635' },
  { id: 'royal-amethyst', label: 'Royal Amethyst', primaryColor: '#6d28d9', accentColor: '#f472b6' },
];

export interface ZoneBossSpec {
  id: string;
  name: string;
  zoneName: string;
  unlocksZone: string;
  subjectFocus: 'Physics' | 'Chemistry' | 'Mathematics';
  difficulty: DifficultyTier;
  maxHp: number;
  rewardCoins: number;
  rewardAreaSqFt: number;
  worldX: number;
  worldZ: number;
  primaryHex: string;
  accentHex: string;
}

export const ZONE_BOSSES: ZoneBossSpec[] = [
  {
    id: 'boss-quantum-sentinel',
    name: 'Quantum Sentinel',
    zoneName: 'North Citadel Ruins',
    unlocksZone: 'Quantum Observatory',
    subjectFocus: 'Physics',
    difficulty: 'Moderate',
    maxHp: 220,
    rewardCoins: 260,
    rewardAreaSqFt: 65,
    worldX: 0,
    worldZ: -56,
    primaryHex: '#0284c7',
    accentHex: '#22d3ee',
  },
  {
    id: 'boss-thermo-titan',
    name: 'Thermo Titan',
    zoneName: 'East Reactor Forest',
    unlocksZone: 'Solar Foundry District',
    subjectFocus: 'Chemistry',
    difficulty: 'Hard',
    maxHp: 320,
    rewardCoins: 380,
    rewardAreaSqFt: 95,
    worldX: 52,
    worldZ: -6,
    primaryHex: '#ea580c',
    accentHex: '#facc15',
  },
  {
    id: 'boss-calculus-overlord',
    name: 'Calculus Overlord',
    zoneName: 'West Canyon Bastion',
    unlocksZone: 'Apex Summit Plateau',
    subjectFocus: 'Mathematics',
    difficulty: 'Very Hard',
    maxHp: 440,
    rewardCoins: 540,
    rewardAreaSqFt: 140,
    worldX: -52,
    worldZ: -6,
    primaryHex: '#7c3aed',
    accentHex: '#e879f9',
  },
];

export interface ActiveConstructionPlot {
  id: string;
  label: string;
  x: number;
  z: number;
  totalSec: number;
  remainingSec: number;
  areaRewardSqFt: number;
}

export type EmpireActionType =
  | 'earn-coins'
  | 'unlock-chest'
  | 'unlock-gate'
  | 'build-house'
  | 'build-tower'
  | 'build-wall'
  | 'summon-gaadi'
  | 'summon-ghoda-gaadi'
  | 'summon-senapati'
  | 'deploy-guard'
  | 'revive-player'
  | 'battle-raider'
  | 'palda-war'
  | 'speedup-construction'
  | 'boss-strike';

export interface RivalEmpireSpec {
  id: string;
  name: string;
  commanderName: string;
  areaSqFt: number;
  treasuryCoins: number;
  bannerColor: string;
  tierLabel: string;
  difficulty: DifficultyTier;
  allied: boolean;
}

export interface EmpireSaveState {
  playerNameTag: string;
  avatarId: RobotAvatarId;
  areaSqFt: number;
  coins: number;
  housesBuilt: number;
  watchtowersBuilt: number;
  wallsBuilt: number;
  guardRobots: number;
  hasGaadi: boolean;
  hasGhodaGaadi: boolean;
  hasSenapati: boolean;
  unlockedChests: number;
  raidersDefeated: number;
  quizStreak: number;
  totalQuestionsSolved: number;
  alliedEmpires: Array<{
    id: string;
    name: string;
    areaSqFt: number;
    bannerColor: string;
  }>;
  musicTrack: 'royal-anthem' | 'study-lofi' | 'cyber-party';
  stageMusicPlaying: boolean;
  weaponTier?: number;
  paintPresetId?: string;
  defeatedBossIds?: string[];
  unlockedZones?: string[];
  activeConstructions?: ActiveConstructionPlot[];
}

export interface PaldaBattleState {
  rival: RivalEmpireSpec;
  /** -100 (rival wins) to +100 (player wins), starts at 0 */
  balance: number;
  round: number;
  playerHits: number;
  rivalHits: number;
  status: 'active' | 'player-won' | 'player-lost';
}

export function getRobotAvatarSpec(id: RobotAvatarId): RobotAvatarSpec {
  return ROBOT_AVATARS.find((a) => a.id === id) ?? ROBOT_AVATARS[0];
}

export function getWeaponTierSpec(tier = 1): WeaponTierSpec {
  return WEAPON_TIERS.find((w) => w.tier === tier) ?? WEAPON_TIERS[0];
}

export function getEffectiveAvatarColors(
  avatarId: RobotAvatarId,
  paintPresetId?: string
): { primaryColor: string; accentColor: string; visorColor: string } {
  const base = getRobotAvatarSpec(avatarId);
  const preset = AVATAR_PAINT_PRESETS.find((p) => p.id === paintPresetId);
  if (preset && preset.primaryColor) {
    return {
      primaryColor: preset.primaryColor,
      accentColor: preset.accentColor,
      visorColor: base.visorColor,
    };
  }
  return {
    primaryColor: base.primaryColor,
    accentColor: base.accentColor,
    visorColor: base.visorColor,
  };
}

export function createInitialEmpireState(
  avatarId: RobotAvatarId = 'prepsbot-prime',
  playerNameTag = 'PrepsKM'
): EmpireSaveState {
  return {
    playerNameTag: playerNameTag.trim() || 'PrepsKM',
    avatarId,
    areaSqFt: 10, // Strictly starts at 10 sq. ft. per blueprint
    coins: 160,
    housesBuilt: 2,
    watchtowersBuilt: 1,
    wallsBuilt: 1,
    guardRobots: 2,
    hasGaadi: false,
    hasGhodaGaadi: false,
    hasSenapati: false,
    unlockedChests: 0,
    raidersDefeated: 0,
    quizStreak: 0,
    totalQuestionsSolved: 0,
    alliedEmpires: [],
    musicTrack: 'royal-anthem',
    stageMusicPlaying: false,
    weaponTier: 1,
    paintPresetId: 'default',
    defeatedBossIds: [],
    unlockedZones: ['Starter Village'],
    activeConstructions: [],
  };
}

export function selectDifficultyForStake(
  action: EmpireActionType,
  areaSqFt = 10
): DifficultyTier {
  switch (action) {
    case 'earn-coins':
    case 'unlock-chest':
    case 'unlock-gate':
    case 'speedup-construction':
      return 'Easy';
    case 'build-house':
    case 'build-wall':
    case 'summon-gaadi':
    case 'summon-ghoda-gaadi':
    case 'battle-raider':
      return 'Moderate';
    case 'build-tower':
    case 'deploy-guard':
    case 'summon-senapati':
    case 'revive-player':
    case 'boss-strike':
      return 'Hard';
    case 'palda-war':
      if (areaSqFt >= 1000) return 'Very Hard';
      if (areaSqFt >= 100) return 'Hard';
      return 'Moderate';
  }
}

export function getActionCoinCost(
  action: EmpireActionType,
  avatarId: RobotAvatarId
): number {
  const avatar = getRobotAvatarSpec(avatarId);
  const baseCostMap: Record<EmpireActionType, number> = {
    'earn-coins': 0,
    'unlock-chest': 0,
    'unlock-gate': 0,
    'build-house': 80,
    'build-tower': 120,
    'build-wall': 60,
    'summon-gaadi': 100,
    'summon-ghoda-gaadi': 90,
    'summon-senapati': 150,
    'deploy-guard': 75,
    'revive-player': 0,
    'battle-raider': 0,
    'palda-war': 0,
    'speedup-construction': 0,
    'boss-strike': 0,
  };
  const base = baseCostMap[action];
  const isArchitecture =
    action === 'build-house' || action === 'build-tower' || action === 'build-wall';
  if (isArchitecture && avatar.buildCostDiscount > 0) {
    return Math.round(base * (1 - avatar.buildCostDiscount));
  }
  return base;
}

export function computeQuizRewardCoins(
  difficulty: DifficultyTier,
  streak: number,
  avatarId: RobotAvatarId
): number {
  const base: Record<DifficultyTier, number> = {
    Easy: 40,
    Moderate: 70,
    Hard: 110,
    'Very Hard': 160,
  };
  const avatar = getRobotAvatarSpec(avatarId);
  const streakMult = 1 + Math.min(streak, 6) * 0.1;
  return Math.round(base[difficulty] * streakMult * avatar.coinMultiplier);
}

/**
 * Tiered Fair Matchmaking strictly matching Blueprint Section 7.2:
 * - 10 to 99 sq. ft. -> rivals 15–100 sq. ft.
 * - 100 to 999 sq. ft. -> rivals 120–950 sq. ft.
 * - 1,000+ sq. ft. -> rivals 1,400–3,000 sq. ft.
 */
export function getMatchmakingBracket(areaSqFt: number): {
  minArea: number;
  maxArea: number;
  tierLabel: string;
  difficulty: DifficultyTier;
} {
  if (areaSqFt < 100) {
    return {
      minArea: 15,
      maxArea: 100,
      tierLabel: 'Starter Frontier (15–100 sq. ft.)',
      difficulty: 'Moderate',
    };
  }
  if (areaSqFt < 1000) {
    return {
      minArea: 120,
      maxArea: 950,
      tierLabel: 'Mid-Tier Kingdoms (100–999 sq. ft.)',
      difficulty: 'Hard',
    };
  }
  return {
    minArea: 1400,
    maxArea: 3000,
    tierLabel: 'Imperial Titans (1,400–3,000 sq. ft.)',
    difficulty: 'Very Hard',
  };
}

export function generateMatchedRivals(
  playerAreaSqFt: number,
  alliedIds: string[] = []
): RivalEmpireSpec[] {
  const bracket = getMatchmakingBracket(playerAreaSqFt);
  const span = bracket.maxArea - bracket.minArea;
  const templates = [
    {
      id: 'rival-vikram',
      name: 'Vikramgarh Outpost',
      commanderName: 'Senapati Vikram',
      ratio: 0.18,
      bannerColor: '#ef4444',
    },
    {
      id: 'rival-nalanda',
      name: 'Nalanda Bastion',
      commanderName: 'Acharya Rudra',
      ratio: 0.54,
      bannerColor: '#f59e0b',
    },
    {
      id: 'rival-indraprastha',
      name: 'Indraprastha Citadel',
      commanderName: 'Samrat Dev',
      ratio: 0.92,
      bannerColor: '#8b5cf6',
    },
  ];

  const alliedSet = new Set(alliedIds);
  return templates.map((t) => {
    const areaSqFt = Math.round(bracket.minArea + span * t.ratio);
    return {
      id: t.id,
      name: t.name,
      commanderName: t.commanderName,
      areaSqFt,
      treasuryCoins: Math.round(areaSqFt * 1.4),
      bannerColor: t.bannerColor,
      tierLabel: bracket.tierLabel,
      difficulty: bracket.difficulty,
      allied: alliedSet.has(t.id),
    };
  });
}

export function startPaldaBattle(rival: RivalEmpireSpec): PaldaBattleState {
  return {
    rival,
    balance: 0,
    round: 1,
    playerHits: 0,
    rivalHits: 0,
    status: 'active',
  };
}

export function applyPaldaAnswer(
  battle: PaldaBattleState,
  isCorrect: boolean,
  responseTimeSec: number
): PaldaBattleState {
  if (battle.status !== 'active') return battle;
  // Faster correct answers grant heavier tug-of-war momentum (+30 to +45)
  const speedBonus = Math.max(0, Math.min(15, Math.round((15 - responseTimeSec) * 1.1)));
  const delta = isCorrect ? 30 + speedBonus : -35;
  const nextBalance = Math.max(-100, Math.min(100, battle.balance + delta));

  let status: PaldaBattleState['status'] = 'active';
  if (nextBalance >= 100) status = 'player-won';
  else if (nextBalance <= -100) status = 'player-lost';

  return {
    ...battle,
    balance: nextBalance,
    round: battle.round + 1,
    playerHits: battle.playerHits + (isCorrect ? 1 : 0),
    rivalHits: battle.rivalHits + (isCorrect ? 0 : 1),
    status,
  };
}

/**
 * Post-Battle Outcome Resolution per Blueprint Section 7.2:
 * - annex ('Hadap Lo'): absorbs rival's sq. ft. & treasury coins
 * - ally ('Chhod Do' / 'Dosti'): spares rival as a Connected Allied Empire + goodwill coins
 * - defeat: resets territory to 10 sq. ft. starter plot while preserving avatar & learned concepts
 */
export function resolvePaldaOutcome(
  empire: EmpireSaveState,
  rival: RivalEmpireSpec,
  outcome: 'annex' | 'ally' | 'defeat'
): EmpireSaveState {
  if (outcome === 'annex') {
    return {
      ...empire,
      areaSqFt: empire.areaSqFt + rival.areaSqFt,
      coins: empire.coins + rival.treasuryCoins,
      alliedEmpires: empire.alliedEmpires.filter((a) => a.id !== rival.id),
    };
  }
  if (outcome === 'ally') {
    const alreadyAllied = empire.alliedEmpires.some((a) => a.id === rival.id);
    return {
      ...empire,
      areaSqFt: empire.areaSqFt + Math.round(rival.areaSqFt * 0.25),
      coins: empire.coins + Math.round(rival.treasuryCoins * 0.6),
      alliedEmpires: alreadyAllied
        ? empire.alliedEmpires
        : [
            ...empire.alliedEmpires,
            {
              id: rival.id,
              name: rival.name,
              areaSqFt: rival.areaSqFt,
              bannerColor: rival.bannerColor,
            },
          ],
    };
  }
  // Defeat resets territory back to 10 sq. ft. starter base
  return {
    ...empire,
    areaSqFt: 10,
    coins: Math.max(60, Math.round(empire.coins * 0.5)),
    quizStreak: 0,
  };
}

export const HOUSE_PLOT_ANCHORS: Array<[number, number]> = [
  [-22, -10],
  [-22, 6],
  [22, 10],
  [-34, -2],
  [34, -2],
  [22, 26],
  [-12, 26],
  [12, -16],
];

/**
 * Spawns a live 3D house construction plot with a 45-second countdown timer.
 * Answering a Study Quiz speeds up construction by 30s or finishes it instantly!
 */
export function startHouseConstructionPlot(
  empire: EmpireSaveState,
  customCoords?: { x: number; z: number }
): { next: EmpireSaveState; plot: ActiveConstructionPlot | null; error?: string } {
  const cost = getActionCoinCost('build-house', empire.avatarId);
  if (empire.coins < cost) {
    return { next: empire, plot: null, error: `Need ${cost} Empire Coins to start construction.` };
  }
  const active = empire.activeConstructions ?? [];
  const nextIndex = empire.housesBuilt + active.length;
  const anchor = HOUSE_PLOT_ANCHORS[nextIndex % HOUSE_PLOT_ANCHORS.length];
  const plot: ActiveConstructionPlot = {
    id: `plot-${Date.now()}-${nextIndex}`,
    label: `Scholar Villa #${nextIndex + 1}`,
    x: customCoords ? customCoords.x : anchor[0],
    z: customCoords ? customCoords.z : anchor[1],
    totalSec: 45,
    remainingSec: 45,
    areaRewardSqFt: 25,
  };
  return {
    next: {
      ...empire,
      coins: empire.coins - cost,
      activeConstructions: [...active, plot],
    },
    plot,
  };
}

/**
 * Decrements active construction timers by deltaSec and completes any finished plots.
 */
export function tickConstructionPlots(
  empire: EmpireSaveState,
  deltaSec: number
): { next: EmpireSaveState; completedCount: number } {
  const active = empire.activeConstructions ?? [];
  if (active.length === 0) return { next: empire, completedCount: 0 };

  let completedCount = 0;
  let areaGain = 0;
  const remaining: ActiveConstructionPlot[] = [];

  for (const plot of active) {
    const rem = Math.max(0, plot.remainingSec - deltaSec);
    if (rem <= 0) {
      completedCount++;
      areaGain += plot.areaRewardSqFt;
    } else {
      remaining.push({ ...plot, remainingSec: rem });
    }
  }

  if (completedCount === 0 && remaining.every((p, i) => p.remainingSec === active[i].remainingSec)) {
    return { next: empire, completedCount: 0 };
  }

  return {
    next: {
      ...empire,
      housesBuilt: empire.housesBuilt + completedCount,
      areaSqFt: empire.areaSqFt + areaGain,
      activeConstructions: remaining,
    },
    completedCount,
  };
}

/**
 * Applies a Quiz Speed-Up boost (-boostSec, default instant completion boost of 45s or 30s)
 * to the earliest active construction plot.
 */
export function speedUpConstructionPlot(
  empire: EmpireSaveState,
  plotId?: string,
  boostSec = 45
): { next: EmpireSaveState; completed: boolean; boostedPlotLabel: string | null } {
  const active = empire.activeConstructions ?? [];
  if (active.length === 0) {
    return { next: empire, completed: false, boostedPlotLabel: null };
  }
  const target = plotId ? active.find((p) => p.id === plotId) ?? active[0] : active[0];
  let completed = false;
  let areaGain = 0;
  const remaining: ActiveConstructionPlot[] = [];

  for (const plot of active) {
    if (plot.id !== target.id) {
      remaining.push(plot);
      continue;
    }
    const nextRem = Math.max(0, plot.remainingSec - boostSec);
    if (nextRem <= 0) {
      completed = true;
      areaGain += plot.areaRewardSqFt;
    } else {
      remaining.push({ ...plot, remainingSec: nextRem });
    }
  }

  return {
    next: {
      ...empire,
      housesBuilt: empire.housesBuilt + (completed ? 1 : 0),
      areaSqFt: empire.areaSqFt + areaGain,
      activeConstructions: remaining,
    },
    completed,
    boostedPlotLabel: target.label,
  };
}

/**
 * Awards Zone AI Boss defeat coins, territory, and unlocks its zone.
 */
export function applyZoneBossDefeat(
  empire: EmpireSaveState,
  boss: ZoneBossSpec
): { next: EmpireSaveState; firstTimeUnlock: boolean } {
  const defeated = empire.defeatedBossIds ?? [];
  const zones = empire.unlockedZones ?? ['Starter Village'];
  const firstTimeUnlock = !defeated.includes(boss.id);
  const coinReward = firstTimeUnlock ? boss.rewardCoins : Math.round(boss.rewardCoins * 0.4);
  const areaReward = firstTimeUnlock ? boss.rewardAreaSqFt : 15;

  return {
    next: {
      ...empire,
      coins: empire.coins + coinReward,
      areaSqFt: empire.areaSqFt + areaReward,
      defeatedBossIds: firstTimeUnlock ? [...defeated, boss.id] : defeated,
      unlockedZones: zones.includes(boss.unlocksZone) ? zones : [...zones, boss.unlocksZone],
    },
    firstTimeUnlock,
  };
}

/**
 * Upgrades player's Cyber-Blaster to the next weapon tier (1 -> 4).
 */
export function upgradeEmpireWeapon(
  empire: EmpireSaveState
): { next: EmpireSaveState; upgradedTo: WeaponTierSpec | null; error?: string } {
  const currentTier = empire.weaponTier ?? 1;
  const nextSpec = WEAPON_TIERS.find((w) => w.tier === currentTier + 1);
  if (!nextSpec) {
    return { next: empire, upgradedTo: null, error: 'Weapon is already at maximum tier!' };
  }
  if (empire.coins < nextSpec.upgradeCost) {
    return {
      next: empire,
      upgradedTo: null,
      error: `Need ${nextSpec.upgradeCost} Empire Coins for ${nextSpec.name}.`,
    };
  }
  return {
    next: {
      ...empire,
      coins: empire.coins - nextSpec.upgradeCost,
      weaponTier: nextSpec.tier,
    },
    upgradedTo: nextSpec,
  };
}
