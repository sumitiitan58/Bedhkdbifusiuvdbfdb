export type FormulaSubjectFilter = 'Mixed' | 'Physics' | 'Chemistry' | 'Mathematics';

export interface FormulaGateChallenge {
  id: string;
  subject: 'Physics' | 'Chemistry' | 'Mathematics';
  prompt: string;
  lanes: [string, string, string];
  correctLane: 0 | 1 | 2;
  concept: string;
}

export interface FormulaRunnerState {
  lane: 0 | 1 | 2;
  speedKmh: number;
  shields: number;
  maxShields: number;
  score: number;
  combo: number;
  maxCombo: number;
  nitroTimer: number;
  timeSlowTimer: number;
  shieldPowerActive: boolean;
  timeSlowCharges: number;
  shieldCharges: number;
  nitroCharges: number;
  distanceMeters: number;
  gatesCleared: number;
  gatesAttempted: number;
  status: 'title' | 'playing' | 'gameover';
}

export const FORMULA_RUNNER_BANK: FormulaGateChallenge[] = [
  {
    id: 'fr-1',
    subject: 'Physics',
    prompt: 'Escape Velocity from Earth surface',
    lanes: ['√(2gR)', '√(gR)', '2gR²'],
    correctLane: 0,
    concept: 'Gravitation',
  },
  {
    id: 'fr-2',
    subject: 'Physics',
    prompt: 'Electric Flux via Gauss Law',
    lanes: ['q · ε₀', 'q / ε₀', 'q / (4πε₀)'],
    correctLane: 1,
    concept: 'Electrostatics',
  },
  {
    id: 'fr-3',
    subject: 'Chemistry',
    prompt: 'First-Order Half-Life (t₁/₂)',
    lanes: ['k / 0.693', '1 / (k[A]₀)', '0.693 / k'],
    correctLane: 2,
    concept: 'Chemical Kinetics',
  },
  {
    id: 'fr-4',
    subject: 'Mathematics',
    prompt: 'Derivative of tan(x)',
    lanes: ['sec²(x)', 'cot(x)', 'sec(x)tan(x)'],
    correctLane: 0,
    concept: 'Differential Calculus',
  },
  {
    id: 'fr-5',
    subject: 'Physics',
    prompt: 'de Broglie Wavelength (λ)',
    lanes: ['h · p', 'h / p', 'p / h'],
    correctLane: 1,
    concept: 'Modern Physics',
  },
  {
    id: 'fr-6',
    subject: 'Chemistry',
    prompt: 'Gibbs Free Energy Standard Relation',
    lanes: ['ΔH + TΔS', 'ΔH − TΔS', 'TΔS − ΔH'],
    correctLane: 1,
    concept: 'Thermodynamics',
  },
  {
    id: 'fr-7',
    subject: 'Mathematics',
    prompt: 'Integral ∫ (1 / x) dx',
    lanes: ['−1/x² + C', 'eˣ + C', 'ln|x| + C'],
    correctLane: 2,
    concept: 'Indefinite Integration',
  },
  {
    id: 'fr-8',
    subject: 'Physics',
    prompt: 'Energy stored in a Capacitor',
    lanes: ['½ CV²', 'CV', 'C / V²'],
    correctLane: 0,
    concept: 'Capacitance',
  },
  {
    id: 'fr-9',
    subject: 'Chemistry',
    prompt: 'Ideal Gas Equation',
    lanes: ['P = nRTV', 'PV = nRT', 'PT = nRV'],
    correctLane: 1,
    concept: 'States of Matter',
  },
  {
    id: 'fr-10',
    subject: 'Mathematics',
    prompt: 'Sum of infinite GP (|r| < 1)',
    lanes: ['a / (1 + r)', 'a(1 − r)', 'a / (1 − r)'],
    correctLane: 2,
    concept: 'Sequences & Series',
  },
  {
    id: 'fr-11',
    subject: 'Physics',
    prompt: 'Lorentz Magnetic Force on charge q',
    lanes: ['q(v × B)', 'q(E × B)', 'qv / B'],
    correctLane: 0,
    concept: 'Magnetism',
  },
  {
    id: 'fr-12',
    subject: 'Chemistry',
    prompt: 'Spin-Only Magnetic Moment (BM)',
    lanes: ['n(n+2)', '√[n(n+2)]', '√(2n)'],
    correctLane: 1,
    concept: 'Coordination Chemistry',
  },
  {
    id: 'fr-13',
    subject: 'Physics',
    prompt: 'Time period of Simple Pendulum',
    lanes: ['2π√(g/L)', '2π√(L/g)', 'π√(L/g)'],
    correctLane: 1,
    concept: 'SHM & Waves',
  },
  {
    id: 'fr-14',
    subject: 'Chemistry',
    prompt: 'Arrhenius Rate Equation',
    lanes: ['k = A·e^(+Ea/RT)', 'k = A·e^(−Ea/RT)', 'k = Ea/(RT)'],
    correctLane: 1,
    concept: 'Chemical Kinetics',
  },
  {
    id: 'fr-15',
    subject: 'Mathematics',
    prompt: 'Euler Identity (e^(iθ))',
    lanes: ['cos θ − i sin θ', 'sin θ + i cos θ', 'cos θ + i sin θ'],
    correctLane: 2,
    concept: 'Complex Numbers',
  },
  {
    id: 'fr-16',
    subject: 'Mathematics',
    prompt: 'sin(2θ) Double-Angle Identity',
    lanes: ['2 sin θ cos θ', 'cos²θ − sin²θ', '2 tan θ / (1 − tan²θ)'],
    correctLane: 0,
    concept: 'Trigonometry',
  },
];

export function getFormulaRunnerBank(filter: FormulaSubjectFilter): FormulaGateChallenge[] {
  if (filter === 'Mixed') return FORMULA_RUNNER_BANK;
  const scoped = FORMULA_RUNNER_BANK.filter((item) => item.subject === filter);
  return scoped.length > 0 ? scoped : FORMULA_RUNNER_BANK;
}

export function getFormulaStreakMultiplier(combo: number): number {
  if (combo >= 12) return 5;
  if (combo >= 7) return 3;
  if (combo >= 3) return 2;
  return 1;
}

export function createInitialFormulaRunnerState(): FormulaRunnerState {
  return {
    lane: 1,
    speedKmh: 145,
    shields: 3,
    maxShields: 3,
    score: 0,
    combo: 0,
    maxCombo: 0,
    nitroTimer: 0,
    timeSlowTimer: 0,
    shieldPowerActive: false,
    timeSlowCharges: 1,
    shieldCharges: 1,
    nitroCharges: 1,
    distanceMeters: 0,
    gatesCleared: 0,
    gatesAttempted: 0,
    status: 'title',
  };
}

export function resolveFormulaGatePass(
  state: FormulaRunnerState,
  chosenLane: 0 | 1 | 2,
  correctLane: 0 | 1 | 2
): { nextState: FormulaRunnerState; hitCorrect: boolean; shieldAbsorbed?: boolean } {
  const hitCorrect = chosenLane === correctLane;
  if (hitCorrect) {
    const nextCombo = state.combo + 1;
    const multiplier = getFormulaStreakMultiplier(nextCombo);
    const earnedPowerUp = nextCombo > 0 && nextCombo % 5 === 0;
    const cycleSlot = (nextCombo / 5) % 3;
    return {
      hitCorrect: true,
      nextState: {
        ...state,
        combo: nextCombo,
        maxCombo: Math.max(state.maxCombo, nextCombo),
        score: state.score + Math.round(100 * multiplier),
        speedKmh: Math.min(340, state.speedKmh + 18),
        nitroTimer: Math.max(state.nitroTimer, 1.8),
        timeSlowCharges: state.timeSlowCharges + (earnedPowerUp && cycleSlot === 1 ? 1 : 0),
        shieldCharges: state.shieldCharges + (earnedPowerUp && cycleSlot === 2 ? 1 : 0),
        nitroCharges: state.nitroCharges + (earnedPowerUp && cycleSlot === 0 ? 1 : 0),
        gatesCleared: state.gatesCleared + 1,
        gatesAttempted: state.gatesAttempted + 1,
      },
    };
  }

  // Active Shield power-up absorbs 1 wrong gate without losing a life!
  if (state.shieldPowerActive) {
    return {
      hitCorrect: false,
      shieldAbsorbed: true,
      nextState: {
        ...state,
        shieldPowerActive: false,
        combo: 0,
        gatesAttempted: state.gatesAttempted + 1,
      },
    };
  }

  const nextShields = Math.max(0, state.shields - 1);
  return {
    hitCorrect: false,
    nextState: {
      ...state,
      combo: 0,
      shields: nextShields,
      speedKmh: Math.max(100, state.speedKmh - 36),
      nitroTimer: 0,
      gatesAttempted: state.gatesAttempted + 1,
      status: nextShields <= 0 ? 'gameover' : state.status,
    },
  };
}

// ==========================================
// CONCEPT TOWER DEFENSE LOGIC (10 Waves + 4 Turrets)
// ==========================================

export type TurretTypeId = 'optics-laser' | 'organic-acid' | 'calculus-pulse' | 'ncert-amplifier';

export interface TurretArchetype {
  id: TurretTypeId;
  hotkey: string;
  name: string;
  shortName: string;
  subject: 'Physics' | 'Chemistry' | 'Mathematics' | 'Biology';
  color: string;
  baseCost: number;
  baseDamage: number;
  baseRange: number;
  fireIntervalSec: number;
  splashRadius?: number;
  slowFactor?: number;
  auraBoost?: number;
  description: string;
}

export const TURRET_ARCHETYPES: Record<TurretTypeId, TurretArchetype> = {
  'optics-laser': {
    id: 'optics-laser',
    hotkey: '1',
    name: 'Physics Laser',
    shortName: 'Physics Laser',
    subject: 'Physics',
    color: '#22d3ee',
    baseCost: 60,
    baseDamage: 26,
    baseRange: 185,
    fireIntervalSec: 0.58,
    description: 'High-speed coherent beam shredding Silly-Mistake Drones.',
  },
  'organic-acid': {
    id: 'organic-acid',
    hotkey: '2',
    name: 'Chem Splash',
    shortName: 'Chem Splash',
    subject: 'Chemistry',
    color: '#34d399',
    baseCost: 80,
    baseDamage: 34,
    baseRange: 155,
    fireIntervalSec: 1.0,
    splashRadius: 68,
    description: 'Corrosive AoE splash shell hitting clusters of Sign-Error Sprinters.',
  },
  'calculus-pulse': {
    id: 'calculus-pulse',
    hotkey: '3',
    name: 'Maths Freezer',
    shortName: 'Maths Freezer',
    subject: 'Mathematics',
    color: '#c084fc',
    baseCost: 70,
    baseDamage: 22,
    baseRange: 195,
    fireIntervalSec: 0.95,
    slowFactor: 0.52,
    description: 'Cryo-integral shockwave slowing enemies by 48% along the path.',
  },
  'ncert-amplifier': {
    id: 'ncert-amplifier',
    hotkey: '4',
    name: 'NCERT Amplifier',
    shortName: 'NCERT Amp',
    subject: 'Biology',
    color: '#f97316',
    baseCost: 50,
    baseDamage: 16,
    baseRange: 175,
    fireIntervalSec: 1.15,
    auraBoost: 1.25,
    description: 'Boosts nearby towers by +25% damage and pulses golden NCERT waves.',
  },
};

export interface PlacedTurret {
  id: string;
  slotIndex: number;
  type: TurretTypeId;
  level: number; // Lv.1 to Lv.3
  x: number;
  y: number;
  cooldownSec: number;
  ammo: number;
  maxAmmo: number;
  totalSpent?: number;
}

export type EnemyArchetypeId = 'silly-drone' | 'sign-sprinter' | 'trap-boss' | 'mega-boss';

export interface TowerEnemy {
  id: string;
  archetype: EnemyArchetypeId;
  label: string;
  hp: number;
  maxHp: number;
  speed: number;
  slowTimer: number;
  progress: number; // 0 to 1 along path
  rewardEnergy: number;
  coreDamage: number;
  color: string;
}

export const TOTAL_DEFENSE_WAVES = 10;

export function getTurretStats(turret: PlacedTurret, auraMultiplier = 1): {
  damage: number;
  range: number;
  fireIntervalSec: number;
  upgradeCost: number;
  sellRefund: number;
} {
  const base = TURRET_ARCHETYPES[turret.type];
  const levelMult = 1 + (turret.level - 1) * 0.5;
  return {
    damage: Math.round(base.baseDamage * levelMult * auraMultiplier),
    range: Math.round(base.baseRange * (1 + (turret.level - 1) * 0.12)),
    fireIntervalSec: Math.max(0.28, base.fireIntervalSec * Math.pow(0.88, turret.level - 1)),
    upgradeCost: Math.round(base.baseCost * (0.85 * turret.level)),
    sellRefund: Math.round((turret.totalSpent || base.baseCost) * 0.7),
  };
}

export function createWaveEnemies(waveNumber: number): TowerEnemy[] {
  const enemies: TowerEnemy[] = [];
  const isFinalMegaWave = waveNumber >= TOTAL_DEFENSE_WAVES;
  const count = isFinalMegaWave ? 10 : 4 + Math.min(waveNumber, 9) * 2;

  for (let i = 0; i < count; i++) {
    const isMegaBoss = isFinalMegaWave && i === count - 1;
    const isBoss = !isMegaBoss && waveNumber >= 2 && i === count - 1;
    const isSprinter = !isMegaBoss && !isBoss && i % 3 === 1;
    const archetype: EnemyArchetypeId = isMegaBoss
      ? 'mega-boss'
      : isBoss
        ? 'trap-boss'
        : isSprinter
          ? 'sign-sprinter'
          : 'silly-drone';

    const baseHp = isMegaBoss
      ? 1450
      : isBoss
        ? 230 + waveNumber * 65
        : isSprinter
          ? 70 + waveNumber * 18
          : 95 + waveNumber * 22;

    enemies.push({
      id: `w${waveNumber}-e${i}-${Date.now()}`,
      archetype,
      label: isMegaBoss
        ? 'Negative-Mark Mega Boss'
        : isBoss
          ? 'Concept-Trap Boss'
          : isSprinter
            ? 'Sign-Error Sprinter'
            : 'Silly-Mistake Drone',
      hp: baseHp,
      maxHp: baseHp,
      speed: isMegaBoss ? 0.03 : isBoss ? 0.042 : isSprinter ? 0.092 : 0.064,
      slowTimer: 0,
      progress: -i * 0.1,
      rewardEnergy: isMegaBoss ? 200 : isBoss ? 80 : isSprinter ? 24 : 18,
      coreDamage: isMegaBoss ? 8 : isBoss ? 4 : isSprinter ? 2 : 1,
      color: isMegaBoss ? '#ef4444' : isBoss ? '#f43f5e' : isSprinter ? '#fbbf24' : '#fb923c',
    });
  }
  return enemies;
}

export function samplePathPoint(
  waypoints: ReadonlyArray<{ x: number; y: number }>,
  progress: number
): { x: number; y: number } {
  if (waypoints.length === 0) return { x: 0, y: 0 };
  if (progress <= 0) return waypoints[0];
  if (progress >= 1) return waypoints[waypoints.length - 1];

  const segLengths: number[] = [];
  let total = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const dx = waypoints[i + 1].x - waypoints[i].x;
    const dy = waypoints[i + 1].y - waypoints[i].y;
    const len = Math.hypot(dx, dy);
    segLengths.push(len);
    total += len;
  }
  let targetDist = progress * total;
  for (let i = 0; i < segLengths.length; i++) {
    if (targetDist <= segLengths[i] || i === segLengths.length - 1) {
      const t = segLengths[i] > 0 ? targetDist / segLengths[i] : 0;
      return {
        x: waypoints[i].x + (waypoints[i + 1].x - waypoints[i].x) * t,
        y: waypoints[i].y + (waypoints[i + 1].y - waypoints[i].y) * t,
      };
    }
    targetDist -= segLengths[i];
  }
  return waypoints[waypoints.length - 1];
}
