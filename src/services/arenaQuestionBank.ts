import { loadBlueprintQuestions } from './blueprintStore';
import type { BlueprintQuestionItem, DifficultyTier } from '../utils/chatHistoryLogic';

export type ArenaQuestionSubject = 'Physics' | 'Chemistry' | 'Mathematics' | 'Biology' | 'Mixed';

export interface ArenaQuestionQuery {
  subject?: ArenaQuestionSubject;
  classTrack?: string;
  difficulty?: DifficultyTier;
  count?: number;
}

const LOCAL_FALLBACK_QUESTIONS: BlueprintQuestionItem[] = [
  {
    id: 'aq-phy-1',
    questionNumber: 1,
    examTrack: 'JEE Main',
    subjectName: 'Physics',
    chapterName: 'Electrostatics',
    difficultyTier: 'Easy',
    questionType: 'single-mcq',
    questionText: 'A charge +q is placed at the centre of a cube of side a. The electric flux through ONE face of the cube is:',
    optionTexts: ['q / (6ε₀)', 'q / ε₀', 'q / (2ε₀)', 'q / (4ε₀)'],
    correctOptionIndices: [0],
    solutionText: 'By Gauss Law, total flux is q/ε₀ across 6 symmetric faces, so one face carries q/(6ε₀).',
    publishedTargets: ['apex-arena'],
    createdAtIso: '2026-11-28T00:00:00.000Z',
  },
  {
    id: 'aq-phy-2',
    questionNumber: 2,
    examTrack: 'JEE Main',
    subjectName: 'Physics',
    chapterName: 'Gravitation',
    difficultyTier: 'Easy',
    questionType: 'single-mcq',
    questionText: 'The escape velocity from the surface of Earth of radius R and surface gravity g is:',
    optionTexts: ['√(gR)', '√(2gR)', '2√(gR)', '√(gR / 2)'],
    correctOptionIndices: [1],
    solutionText: 'Setting ½mv² = GMm/R with GM = gR² yields v_e = √(2gR).',
    publishedTargets: ['apex-arena'],
    createdAtIso: '2026-11-28T00:00:00.000Z',
  },
  {
    id: 'aq-phy-3',
    questionNumber: 3,
    examTrack: 'JEE Main',
    subjectName: 'Physics',
    chapterName: 'Current Electricity',
    difficultyTier: 'Moderate',
    questionType: 'single-mcq',
    questionText: 'A wire of resistance R is stretched uniformly to double its original length at constant volume. Its new resistance is:',
    optionTexts: ['2R', '4R', 'R / 2', '8R'],
    correctOptionIndices: [1],
    solutionText: 'At constant volume R ∝ L², so doubling L increases resistance by 2² = 4 times (4R).',
    publishedTargets: ['apex-arena'],
    createdAtIso: '2026-11-28T00:00:00.000Z',
  },
  {
    id: 'aq-phy-4',
    questionNumber: 4,
    examTrack: 'JEE Advanced',
    subjectName: 'Physics',
    chapterName: 'Ray Optics',
    difficultyTier: 'Hard',
    questionType: 'single-mcq',
    questionText: 'An equiconvex glass lens (μ = 1.5) has focal length 20 cm in air. What is its focal length when immersed in a liquid of refractive index 1.5?',
    optionTexts: ['20 cm', '40 cm', 'Infinity (acts as plane glass)', '−20 cm'],
    correctOptionIndices: [2],
    solutionText: 'From Lens Maker formula, 1/f ∝ (μ_lens/μ_med − 1). When μ_lens = μ_med, 1/f = 0 ⇒ f = ∞.',
    publishedTargets: ['apex-arena'],
    createdAtIso: '2026-11-28T00:00:00.000Z',
  },
  {
    id: 'aq-chem-1',
    questionNumber: 5,
    examTrack: 'NEET',
    subjectName: 'Chemistry',
    chapterName: 'Chemical Bonding',
    difficultyTier: 'Easy',
    questionType: 'single-mcq',
    questionText: 'Which of the following molecules has a linear geometry according to VSEPR theory?',
    optionTexts: ['XeF₂', 'SO₂', 'H₂O', 'SF₄'],
    correctOptionIndices: [0],
    solutionText: 'XeF₂ has 2 bond pairs and 3 equatorial lone pairs (sp³d), yielding a linear molecular shape.',
    publishedTargets: ['apex-arena'],
    createdAtIso: '2026-11-28T00:00:00.000Z',
  },
  {
    id: 'aq-chem-2',
    questionNumber: 6,
    examTrack: 'JEE Main',
    subjectName: 'Chemistry',
    chapterName: 'Electrochemistry',
    difficultyTier: 'Moderate',
    questionType: 'single-mcq',
    questionText: 'At 298 K, the constant factor (2.303 RT / F) used in the Nernst equation equals approximately:',
    optionTexts: ['0.0295 V', '0.0591 V', '0.118 V', '0.591 V'],
    correctOptionIndices: [1],
    solutionText: 'At 298 K, 2.303 × 8.314 × 298 / 96485 ≈ 0.0591 V.',
    publishedTargets: ['apex-arena'],
    createdAtIso: '2026-11-28T00:00:00.000Z',
  },
  {
    id: 'aq-chem-3',
    questionNumber: 7,
    examTrack: 'JEE Main',
    subjectName: 'Chemistry',
    chapterName: 'Organic Mechanisms',
    difficultyTier: 'Moderate',
    questionType: 'single-mcq',
    questionText: 'Which alkyl halide undergoes SN1 solvolysis fastest in aqueous ethanol?',
    optionTexts: ['(CH₃)₃C–Br', 'CH₃CH₂–Br', 'CH₃–Br', '(CH₃)₂CH–Cl'],
    correctOptionIndices: [0],
    solutionText: '3° tert-butyl carbocation is stabilized by 9 α-H hyperconjugation structures and Br⁻ is a better leaving group than Cl⁻.',
    publishedTargets: ['apex-arena'],
    createdAtIso: '2026-11-28T00:00:00.000Z',
  },
  {
    id: 'aq-chem-4',
    questionNumber: 8,
    examTrack: 'JEE Advanced',
    subjectName: 'Chemistry',
    chapterName: 'Thermodynamics',
    difficultyTier: 'Hard',
    questionType: 'single-mcq',
    questionText: 'For a spontaneous process at constant temperature and pressure, the Gibbs free energy change ΔG must satisfy:',
    optionTexts: ['ΔG > 0', 'ΔG = 0', 'ΔG < 0', 'ΔH > 0 always'],
    correctOptionIndices: [2],
    solutionText: 'At constant T and P, spontaneity requires ΔG = ΔH − TΔS < 0.',
    publishedTargets: ['apex-arena'],
    createdAtIso: '2026-11-28T00:00:00.000Z',
  },
  {
    id: 'aq-math-1',
    questionNumber: 9,
    examTrack: 'JEE Main',
    subjectName: 'Mathematics',
    chapterName: 'Calculus',
    difficultyTier: 'Easy',
    questionType: 'single-mcq',
    questionText: 'What is the derivative d/dx [ ln(sec x + tan x) ]?',
    optionTexts: ['sec x', 'tan x', 'sec²x', 'csc x'],
    correctOptionIndices: [0],
    solutionText: 'Differentiating gives (sec x tan x + sec²x) / (sec x + tan x) = sec x.',
    publishedTargets: ['apex-arena'],
    createdAtIso: '2026-11-28T00:00:00.000Z',
  },
  {
    id: 'aq-math-2',
    questionNumber: 10,
    examTrack: 'JEE Main',
    subjectName: 'Mathematics',
    chapterName: 'Matrices & Determinants',
    difficultyTier: 'Moderate',
    questionType: 'single-mcq',
    questionText: 'If A is a 3×3 non-singular matrix with det(A) = 4, then det(adj(A)) equals:',
    optionTexts: ['4', '12', '16', '64'],
    correctOptionIndices: [2],
    solutionText: 'For an n×n matrix, |adj(A)| = |A|^(n−1) = 4^(3−1) = 16.',
    publishedTargets: ['apex-arena'],
    createdAtIso: '2026-11-28T00:00:00.000Z',
  },
  {
    id: 'aq-math-3',
    questionNumber: 11,
    examTrack: 'JEE Advanced',
    subjectName: 'Mathematics',
    chapterName: 'Definite Integration',
    difficultyTier: 'Hard',
    questionType: 'single-mcq',
    questionText: 'The value of ∫₀^(π/2) [ √(sin x) / (√(sin x) + √(cos x)) ] dx is:',
    optionTexts: ['π / 2', 'π / 4', 'π / 8', '1'],
    correctOptionIndices: [1],
    solutionText: 'Using King’s Property x → π/2 − x gives 2I = ∫₀^(π/2) 1 dx = π/2 ⇒ I = π/4.',
    publishedTargets: ['apex-arena'],
    createdAtIso: '2026-11-28T00:00:00.000Z',
  },
  {
    id: 'aq-bio-1',
    questionNumber: 12,
    examTrack: 'NEET',
    subjectName: 'Biology',
    chapterName: 'Molecular Basis of Inheritance',
    difficultyTier: 'Easy',
    questionType: 'single-mcq',
    questionText: 'Which enzyme catalyzes DNA strand polymerization strictly in the 5′ → 3′ direction during bacterial replication?',
    optionTexts: ['DNA Ligase', 'DNA Polymerase III', 'Helicase', 'Primase'],
    correctOptionIndices: [1],
    solutionText: 'DNA Polymerase III is the main replicative polymerase in prokaryotes and elongates strictly 5′ → 3′.',
    publishedTargets: ['apex-arena'],
    createdAtIso: '2026-11-28T00:00:00.000Z',
  },
];

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Shared Apex Arena Question Bank Selector.
 * Merges live blueprintStore questions with resilient instant local fallbacks so games
 * never stall even if network/API storage is unavailable.
 */
export function getGameQuestions(query: ArenaQuestionQuery = {}): BlueprintQuestionItem[] {
  const { subject = 'Mixed', classTrack, difficulty, count = 5 } = query;

  let stored: BlueprintQuestionItem[] = [];
  try {
    stored = loadBlueprintQuestions().filter((q) => q.publishedTargets.includes('apex-arena'));
  } catch {
    stored = [];
  }

  const seen = new Set<string>();
  const combined: BlueprintQuestionItem[] = [];
  for (const item of [...stored, ...LOCAL_FALLBACK_QUESTIONS]) {
    if (!seen.has(item.id)) {
      seen.add(item.id);
      combined.push(item);
    }
  }

  let pool = combined;
  if (subject !== 'Mixed') {
    const subLower = subject.toLowerCase();
    const bySub = pool.filter((q) => q.subjectName.toLowerCase().includes(subLower));
    if (bySub.length > 0) pool = bySub;
  }

  if (classTrack && classTrack !== 'all') {
    const wantsNeet = classTrack.toLowerCase().includes('neet');
    const byTrack = pool.filter((q) =>
      wantsNeet
        ? q.examTrack.toLowerCase().includes('neet') || q.subjectName !== 'Mathematics'
        : q.subjectName !== 'Biology'
    );
    if (byTrack.length > 0) pool = byTrack;
  }

  if (difficulty) {
    const byDiff = pool.filter((q) => q.difficultyTier === difficulty);
    if (byDiff.length > 0) pool = byDiff;
  }

  const shuffled = shuffleArray(pool);
  if (shuffled.length >= count) {
    return shuffled.slice(0, count);
  }

  // Top up from combined bank if strict filter had fewer items than requested
  const remainder = shuffleArray(combined.filter((q) => !shuffled.some((s) => s.id === q.id)));
  return [...shuffled, ...remainder].slice(0, Math.max(1, count));
}
