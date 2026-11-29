import { filterByCurriculumChapters } from './curriculumFilterLogic';

export interface BubbleFormulaItem {
  id: string;
  chapterId: string;
  subject: 'Physics' | 'Chemistry' | 'Mathematics';
  topic: string;
  /** Displayed target value / physical meaning */
  displayedValue: string;
  /** Correct formula expression inside the target bubble */
  formula: string;
  distractors: [string, string, string];
}

export interface ActiveFormulaBubble {
  id: string;
  formula: string;
  isCorrect: boolean;
  /** Normalized horizontal coordinate [12..88] percent */
  xPct: number;
  /** Normalized vertical coordinate [14..94] percent (94 = floor game over line) */
  yPct: number;
  /** Horizontal gentle float velocity (pct/sec) */
  vx: number;
  /** Vertical drift velocity (pct/sec); increases sharply when tapped wrongly */
  vy: number;
  /** True once tapped incorrectly, turning bubble red and dropping it faster */
  dropping: boolean;
  /** Visual radius in px */
  radius: number;
}

export interface BubbleRankTier {
  level: number;
  title: string;
  minScore: number;
  badgeHex: string;
}

export interface BubbleBestRecord {
  highestScore: number;
  highestRankTitle: string;
  highestRankLevel: number;
  bestStreak: number;
}

export interface BubbleGameState {
  status: 'ready' | 'playing' | 'gameover';
  score: number;
  streak: number;
  coinsEarned: number;
  round: number;
  currentPrompt: BubbleFormulaItem;
  bubbles: ActiveFormulaBubble[];
  dangerFloorPct: number;
  lastEvent: 'none' | 'pop' | 'wrong-drop' | 'floor-hit';
  lastFeedback: string;
}

export const BUBBLE_RANKS: BubbleRankTier[] = [
  { level: 1, title: 'Formula Cadet', minScore: 0, badgeHex: '#94A3B8' },
  { level: 2, title: 'Concept Scholar', minScore: 150, badgeHex: '#22D3EE' },
  { level: 3, title: 'JEE/NEET Vanguard', minScore: 400, badgeHex: '#38BDF8' },
  { level: 4, title: 'Equation Maestro', minScore: 750, badgeHex: '#F97316' },
  { level: 5, title: 'Rank Grandmaster', minScore: 1200, badgeHex: '#C6FF00' },
  { level: 6, title: 'Apex Legend', minScore: 1800, badgeHex: '#FACC15' },
];

export const BUBBLE_FORMULA_BANK: BubbleFormulaItem[] = [
  {
    id: 'bf-escape-vel',
    chapterId: 'phy-gravitation-rot',
    subject: 'Physics',
    topic: 'Gravitation',
    displayedValue: 'Escape velocity from Earth surface (11.2 km/s)',
    formula: '√(2gR)',
    distractors: ['√(gR)', '√(gR/2)', '2gR'],
  },
  {
    id: 'bf-gauss-flux',
    chapterId: 'phy-electrostatics',
    subject: 'Physics',
    topic: 'Electrostatics',
    displayedValue: 'Total electric flux through a closed Gaussian surface',
    formula: 'q_in / ε₀',
    distractors: ['q_in · ε₀', 'q_in / 4πε₀r', 'E / A'],
  },
  {
    id: 'bf-projectile-range',
    chapterId: 'phy-kinematics',
    subject: 'Physics',
    topic: 'Kinematics',
    displayedValue: 'Horizontal range of projectile launched at angle θ',
    formula: '(u² sin 2θ) / g',
    distractors: ['(u² sin²θ) / 2g', '(2u sin θ) / g', '(u² cos 2θ) / g'],
  },
  {
    id: 'bf-carnot-eff',
    chapterId: 'phy-thermo',
    subject: 'Physics',
    topic: 'Thermodynamics',
    displayedValue: 'Carnot heat engine efficiency between T_H and T_C',
    formula: '1 − (T_C / T_H)',
    distractors: ['1 − (T_H / T_C)', 'T_C / (T_H − T_C)', '(T_H + T_C) / T_H'],
  },
  {
    id: 'bf-capacitor-energy',
    chapterId: 'phy-electrostatics',
    subject: 'Physics',
    topic: 'Capacitors',
    displayedValue: 'Electrostatic energy stored in capacitor C at voltage V',
    formula: '½ CV²',
    distractors: ['CV²', '½ C²V', 'Q / 2V²'],
  },
  {
    id: 'bf-de-broglie',
    chapterId: 'phy-magnetism-optics',
    subject: 'Physics',
    topic: 'Modern Physics',
    displayedValue: 'de Broglie wavelength of a particle with momentum p',
    formula: 'h / p',
    distractors: ['h · p', 'h / (2mE)', 'hc / p'],
  },
  {
    id: 'bf-lens-maker',
    chapterId: 'phy-magnetism-optics',
    subject: 'Physics',
    topic: 'Ray Optics',
    displayedValue: 'Thin lens focal power 1/f in terms of v and u',
    formula: '1/v − 1/u',
    distractors: ['1/v + 1/u', 'v − u', 'u·v / (u + v)'],
  },
  {
    id: 'bf-first-order-half',
    chapterId: 'chem-physical',
    subject: 'Chemistry',
    topic: 'Chemical Kinetics',
    displayedValue: 'Half-life t₁/₂ of a first-order reaction',
    formula: '0.693 / k',
    distractors: ['[A]₀ / 2k', '1 / (k[A]₀)', '2.303 / k'],
  },
  {
    id: 'bf-nernst-298',
    chapterId: 'chem-physical',
    subject: 'Chemistry',
    topic: 'Electrochemistry',
    displayedValue: 'Cell EMF at 298 K (Nernst equation)',
    formula: 'E° − (0.0591/n) log Q',
    distractors: ['E° + (0.0591/n) log Q', 'nFE°', 'RT ln K'],
  },
  {
    id: 'bf-gibbs-free',
    chapterId: 'chem-physical',
    subject: 'Chemistry',
    topic: 'Chemical Thermodynamics',
    displayedValue: 'Gibbs free energy change ΔG at constant T',
    formula: 'ΔH − TΔS',
    distractors: ['ΔH + TΔS', 'ΔU − PΔV', 'TΔS − ΔH'],
  },
  {
    id: 'bf-bohr-radius',
    chapterId: 'chem-physical',
    subject: 'Chemistry',
    topic: 'Atomic Structure',
    displayedValue: 'Radius of nth Bohr orbit in Å (atomic number Z)',
    formula: '0.529 · n² / Z',
    distractors: ['0.529 · Z / n²', '13.6 · Z² / n²', '0.529 · n / Z²'],
  },
  {
    id: 'bf-aldol-reagent',
    chapterId: 'chem-organic',
    subject: 'Chemistry',
    topic: 'Organic Chemistry',
    displayedValue: 'Classic catalyst condition for Aldol Condensation',
    formula: 'dil. NaOH / Δ',
    distractors: ['conc. KOH (no α-H)', 'Zn-Hg / HCl', 'AlCl₃ (anhyd.)'],
  },
  {
    id: 'bf-cfse-octa',
    chapterId: 'chem-inorganic',
    subject: 'Chemistry',
    topic: 'Coordination Compounds',
    displayedValue: 'Crystal field stabilization energy of one t₂g electron',
    formula: '−0.4 Δ₀',
    distractors: ['+0.6 Δ₀', '−0.6 Δ_t', '+0.4 Δ₀'],
  },
  {
    id: 'bf-kings-integral',
    chapterId: 'math-calculus',
    subject: 'Mathematics',
    topic: 'Definite Integrals',
    displayedValue: 'King’s property equivalent of ∫ₐᵇ f(x) dx',
    formula: '∫ₐᵇ f(a + b − x) dx',
    distractors: ['∫ₐᵇ f(x − a) dx', '∫₀ᵇ f(a − x) dx', '2∫₀ᵃ f(x) dx'],
  },
  {
    id: 'bf-bayes-rule',
    chapterId: 'math-algebra-vectors',
    subject: 'Mathematics',
    topic: 'Probability',
    displayedValue: 'Conditional probability P(A | B)',
    formula: 'P(A ∩ B) / P(B)',
    distractors: ['P(A ∪ B) / P(B)', 'P(A) · P(B)', 'P(A ∩ B) / P(A)'],
  },
  {
    id: 'bf-sin-limit',
    chapterId: 'math-calculus',
    subject: 'Mathematics',
    topic: 'Limits',
    displayedValue: 'Standard trigonometric limit lim(x→0) (sin x / x)',
    formula: '1',
    distractors: ['0', '∞', 'π / 2'],
  },
];

export const BUBBLE_BEST_STORAGE_KEY = 'prepskm_bubble_formula_best_v1';

export function getBubbleRankForScore(score: number): BubbleRankTier {
  let current = BUBBLE_RANKS[0];
  for (const tier of BUBBLE_RANKS) {
    if (score >= tier.minScore) current = tier;
  }
  return current;
}

export function loadBubbleBestRecord(): BubbleBestRecord {
  try {
    if (typeof window === 'undefined') {
      return {
        highestScore: 0,
        highestRankTitle: BUBBLE_RANKS[0].title,
        highestRankLevel: 1,
        bestStreak: 0,
      };
    }
    const raw = window.localStorage.getItem(BUBBLE_BEST_STORAGE_KEY);
    if (!raw) {
      return {
        highestScore: 0,
        highestRankTitle: BUBBLE_RANKS[0].title,
        highestRankLevel: 1,
        bestStreak: 0,
      };
    }
    const parsed = JSON.parse(raw) as Partial<BubbleBestRecord>;
    return {
      highestScore: typeof parsed.highestScore === 'number' ? parsed.highestScore : 0,
      highestRankTitle: parsed.highestRankTitle ?? BUBBLE_RANKS[0].title,
      highestRankLevel: typeof parsed.highestRankLevel === 'number' ? parsed.highestRankLevel : 1,
      bestStreak: typeof parsed.bestStreak === 'number' ? parsed.bestStreak : 0,
    };
  } catch {
    return {
      highestScore: 0,
      highestRankTitle: BUBBLE_RANKS[0].title,
      highestRankLevel: 1,
      bestStreak: 0,
    };
  }
}

export function saveBubbleBestRecord(score: number, streak: number): BubbleBestRecord {
  const prev = loadBubbleBestRecord();
  const rank = getBubbleRankForScore(score);
  const next: BubbleBestRecord = {
    highestScore: Math.max(prev.highestScore, score),
    highestRankTitle: rank.level >= prev.highestRankLevel ? rank.title : prev.highestRankTitle,
    highestRankLevel: Math.max(prev.highestRankLevel, rank.level),
    bestStreak: Math.max(prev.bestStreak, streak),
  };
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(BUBBLE_BEST_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // ignore
  }
  return next;
}

export function pickBubbleFormulaRound(
  selectedChapterIds: string[],
  roundIndex: number,
  excludeId?: string
): BubbleFormulaItem {
  const pool = filterByCurriculumChapters(BUBBLE_FORMULA_BANK, selectedChapterIds);
  const filtered = pool.length > 1 && excludeId ? pool.filter((p) => p.id !== excludeId) : pool;
  const idx = Math.abs(roundIndex) % filtered.length;
  return filtered[idx];
}

export function spawnBubblesForItem(
  item: BubbleFormulaItem,
  roundNumber: number,
  seedOffset = 0
): ActiveFormulaBubble[] {
  const options = [
    { formula: item.formula, isCorrect: true },
    ...item.distractors.map((d) => ({ formula: d, isCorrect: false })),
  ];
  // Deterministic shuffle based on roundNumber + seedOffset so tests & gameplay stay balanced
  const rotated = options.map((_, i) => options[(i + roundNumber + seedOffset) % options.length]);
  const xAnchors = [20, 40, 60, 80];
  const baseDrift = 2.4 + Math.min(roundNumber * 0.35, 3.6);

  return rotated.map((opt, idx) => ({
    id: `${item.id}-r${roundNumber}-b${idx}`,
    formula: opt.formula,
    isCorrect: opt.isCorrect,
    xPct: xAnchors[idx] + ((roundNumber + idx) % 2 === 0 ? -2 : 2),
    yPct: 18 + (idx % 2) * 10,
    vx: (idx % 2 === 0 ? 1 : -1) * (3.2 + idx * 0.7),
    vy: baseDrift + (idx % 2) * 0.5,
    dropping: false,
    radius: 52,
  }));
}

export function createBubbleGameState(selectedChapterIds: string[] = []): BubbleGameState {
  const firstItem = pickBubbleFormulaRound(selectedChapterIds, 0);
  return {
    status: 'ready',
    score: 0,
    streak: 0,
    coinsEarned: 0,
    round: 1,
    currentPrompt: firstItem,
    bubbles: spawnBubblesForItem(firstItem, 1, 1),
    dangerFloorPct: 90,
    lastEvent: 'none',
    lastFeedback: 'Tap the floating bubble matching the displayed value!',
  };
}

/**
 * Resolves tapping a bubble:
 * - Correct tap: awards points + streak + Empire Coins and spawns next round bubbles.
 * - Incorrect tap: immediately drops that bubble downward sharply (+24% drop & heavy gravity);
 *   if it crosses dangerFloorPct -> immediate Game Over!
 */
export function tapFormulaBubble(
  state: BubbleGameState,
  bubbleId: string,
  selectedChapterIds: string[] = []
): BubbleGameState {
  if (state.status !== 'playing') return state;
  const target = state.bubbles.find((b) => b.id === bubbleId);
  if (!target) return state;

  if (target.isCorrect) {
    const nextStreak = state.streak + 1;
    const points = 60 + Math.min(nextStreak, 8) * 15;
    const coins = 20 + Math.min(nextStreak, 5) * 5;
    const nextRound = state.round + 1;
    const nextItem = pickBubbleFormulaRound(selectedChapterIds, nextRound - 1, state.currentPrompt.id);

    return {
      ...state,
      score: state.score + points,
      streak: nextStreak,
      coinsEarned: state.coinsEarned + coins,
      round: nextRound,
      currentPrompt: nextItem,
      bubbles: spawnBubblesForItem(nextItem, nextRound, nextStreak),
      lastEvent: 'pop',
      lastFeedback: `Popped! ${target.formula} (+${points} pts, +${coins} Coins)`,
    };
  }

  // Wrong tap drops the bubble downward sharply!
  let hitBottom = false;
  const updatedBubbles = state.bubbles.map((b) => {
    if (b.id !== bubbleId) return b;
    const nextY = b.yPct + 24;
    if (nextY >= state.dangerFloorPct) hitBottom = true;
    return {
      ...b,
      yPct: Math.min(state.dangerFloorPct, nextY),
      vy: Math.max(b.vy + 18, 22),
      dropping: true,
    };
  });

  if (hitBottom) {
    return {
      ...state,
      status: 'gameover',
      streak: 0,
      bubbles: updatedBubbles,
      lastEvent: 'floor-hit',
      lastFeedback: `Wrong bubble hit the floor! Correct formula was ${state.currentPrompt.formula}.`,
    };
  }

  return {
    ...state,
    streak: 0,
    bubbles: updatedBubbles,
    lastEvent: 'wrong-drop',
    lastFeedback: `Wrong formula! Bubble dropping — pop the right one before it hits bottom!`,
  };
}

/**
 * Advances floating bubble physics by dt seconds (clamped).
 * Any bubble crossing dangerFloorPct triggers Game Over.
 */
export function stepBubblePhysics(state: BubbleGameState, rawDt: number): BubbleGameState {
  if (state.status !== 'playing') return state;
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  let hitBottom = false;

  const updated = state.bubbles.map((b) => {
    let nextX = b.xPct + b.vx * dt;
    let nextVx = b.vx;
    if (nextX < 12) {
      nextX = 12;
      nextVx = Math.abs(nextVx);
    } else if (nextX > 88) {
      nextX = 88;
      nextVx = -Math.abs(nextVx);
    }

    const nextVy = b.dropping ? b.vy + 22 * dt : b.vy;
    const nextY = b.yPct + nextVy * dt;
    if (nextY >= state.dangerFloorPct) {
      hitBottom = true;
    }
    return {
      ...b,
      xPct: nextX,
      yPct: Math.min(state.dangerFloorPct, nextY),
      vx: nextVx,
      vy: nextVy,
    };
  });

  if (hitBottom) {
    return {
      ...state,
      status: 'gameover',
      bubbles: updated,
      lastEvent: 'floor-hit',
      lastFeedback: `A bubble reached the bottom! Correct formula was ${state.currentPrompt.formula}.`,
    };
  }

  return {
    ...state,
    bubbles: updated,
  };
}
