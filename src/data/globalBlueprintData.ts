/**
 * Universal Question JSON Schema & 10X Global Blueprint Data
 * Powers JEE, NEET, Boards, Digital SAT, AP STEM, IB, and MCAT simultaneously —
 * with embedded Option-Trap Autopsy, 50-50 Elimination, Reverse-Feynman AI,
 * Skip-Skill Ego-Traps, Spot-the-Error, Formula-to-Intuition flips, and Mnemonics.
 */

export interface UniversalQuestionOption {
  key: 'A' | 'B' | 'C' | 'D';
  latex: string;
  trapReason: string | null;
  elimHint: string | null;
}

export interface UniversalQuestionRecord {
  id: string;
  examTracks: string[];
  subject: 'Physics' | 'Chemistry' | 'Mathematics' | 'Biology';
  chapter: string;
  roundTag: 'round_1_sureshot' | 'round_2_medium' | 'round_3_tough';
  avgSolveSec: number;
  pyqWeightageScore: number;
  stemLatex: string;
  options: UniversalQuestionOption[];
  correctKey: 'A' | 'B' | 'C' | 'D';
  shortcutTip: string;
  feynmanPrompt: string;
  hackStrategy?: 'Dimensional Analysis' | 'Boundary Limit (x → 0 / ∞)' | 'Symmetry & Sign Check' | 'Unit Elimination';
}

export const UNIVERSAL_BLUEPRINT_QUESTIONS: UniversalQuestionRecord[] = [
  {
    id: 'phy-elec-gauss-042',
    examTracks: ['JEE_MAIN', 'NEET_UG', 'AP_PHYSICS_C'],
    subject: 'Physics',
    chapter: 'Electrostatics & Gauss Law',
    roundTag: 'round_1_sureshot',
    avgSolveSec: 52,
    pyqWeightageScore: 8.8,
    stemLatex:
      'A parallel plate capacitor of plate area A and separation d has two dielectric slabs of thickness d/2 each with constants K₁ = 2 and K₂ = 4 inserted in series. What is the equivalent capacitance?',
    options: [
      { key: 'A', latex: '3ε₀A / d', trapReason: 'Averaged K₁ and K₂ as parallel instead of series slabs', elimHint: 'Parallel combination gives 3ε₀A/d — too large for series!' },
      { key: 'B', latex: '8ε₀A / 3d', trapReason: null, elimHint: null },
      { key: 'C', latex: '4ε₀A / 3d', trapReason: 'Forgot the factor of 2 from half-thickness d/2', elimHint: 'Below minimum possible C when K₁=2 fills whole gap (2ε₀A/d)' },
      { key: 'D', latex: '6ε₀A / d', trapReason: 'Summed K₁ + K₂ without dividing by 2', elimHint: 'Exceeds even the K₂=4 full-slab upper bound (4ε₀A/d)' },
    ],
    correctKey: 'B',
    shortcutTip: 'Bounds Check: Since K₁ = 2 and K₂ = 4, C_eq MUST lie strictly between 2ε₀A/d and 4ε₀A/d, and harmonic mean < arithmetic mean (3). Instantly eliminates A, C, and D in 6 seconds!',
    feynmanPrompt: 'Why does inserting a dielectric slab between capacitor plates increase capacitance even when the plate geometry stays unchanged?',
    hackStrategy: 'Boundary Limit (x → 0 / ∞)',
  },
  {
    id: 'phy-rot-dim-019',
    examTracks: ['JEE_MAIN', 'AP_PHYSICS_C', 'IB_PHYSICS'],
    subject: 'Physics',
    chapter: 'Rotational Mechanics',
    roundTag: 'round_1_sureshot',
    avgSolveSec: 38,
    pyqWeightageScore: 8.4,
    stemLatex:
      'A uniform solid sphere of mass M and radius R rolls without slipping down an incline of height h. Which expression gives its translational speed v at the bottom?',
    options: [
      { key: 'A', latex: '√(10gh / 7)', trapReason: null, elimHint: null },
      { key: 'B', latex: '√(10gR² / 7h)', trapReason: 'Inverted h and R² in rotational energy ratio', elimHint: 'Dimension check: √(gR²/h) stays m/s, but as h → 0 speed blows up to ∞! Impossible.' },
      { key: 'C', latex: '10gh / 7', trapReason: 'Forgot square root after solving for v²', elimHint: 'Units are m²/s² (speed squared), not m/s!' },
      { key: 'D', latex: '√(14gh / 5)', trapReason: 'Used 1 + I/MR² in numerator instead of denominator', elimHint: 'Exceeds frictionless sliding speed √(2gh) — violates energy conservation!' },
    ],
    correctKey: 'A',
    shortcutTip: 'Energy Bound + Units: Speed MUST be < √(2gh) because part of energy goes into rotation. C fails units, B fails h → 0 limit, D exceeds √(2gh). Answer A in 8 seconds!',
    feynmanPrompt: 'Why does a hollow cylinder reach the bottom of an incline slower than a solid sphere of the exact same mass and radius?',
    hackStrategy: 'Dimensional Analysis',
  },
  {
    id: 'math-calc-king-031',
    examTracks: ['JEE_MAIN', 'AP_CALC_BC', 'SAT_DIGITAL'],
    subject: 'Mathematics',
    chapter: 'Definite Integration',
    roundTag: 'round_1_sureshot',
    avgSolveSec: 34,
    pyqWeightageScore: 9.1,
    stemLatex:
      'Evaluate the definite integral I = ∫₀^(π/2) [ √(sin x) / (√(sin x) + √(cos x)) ] dx.',
    options: [
      { key: 'A', latex: 'π / 2', trapReason: 'Forgot to divide by 2 after adding I + I = π/2', elimHint: 'Integrand is strictly < 1 on (0, π/2), so integral MUST be strictly less than π/2.' },
      { key: 'B', latex: 'π / 4', trapReason: null, elimHint: null },
      { key: 'C', latex: '−π / 4', trapReason: 'Sign flip when substituting u = π/2 − x', elimHint: 'Integrand is strictly positive on [0, π/2], so negative answer is impossible.' },
      { key: 'D', latex: 'π', trapReason: 'Doubled the upper limit instead of halving it', elimHint: 'Exceeds upper bound 1 × (π/2) = π/2.' },
    ],
    correctKey: 'B',
    shortcutTip: 'Symmetry Hack: By King’s Property f(x) + f(π/2 − x) = 1, so average value is 1/2 ⇒ I = (b − a)/2 = π/4 immediately!',
    feynmanPrompt: 'Explain intuitively why replacing x with (a + b − x) leaves the area under a curve unchanged.',
    hackStrategy: 'Symmetry & Sign Check',
  },
  {
    id: 'chem-thermo-unit-014',
    examTracks: ['JEE_MAIN', 'NEET_UG', 'MCAT_PREMED', 'AP_CHEM'],
    subject: 'Chemistry',
    chapter: 'Thermodynamics & Equilibrium',
    roundTag: 'round_2_medium',
    avgSolveSec: 46,
    pyqWeightageScore: 7.9,
    stemLatex:
      'For a spontaneous exothermic reaction with ΔH = −40 kJ/mol and ΔS = −100 J/(mol·K), above what temperature T does the reaction become non-spontaneous?',
    options: [
      { key: 'A', latex: '0.4 K', trapReason: 'Classic kJ vs J unit trap — forgot to multiply ΔH by 1000', elimHint: 'Classic NTA kJ vs J unit mismatch (40 / 100 = 0.4).' },
      { key: 'B', latex: '400 K', trapReason: null, elimHint: null },
      { key: 'C', latex: '400 °C', trapReason: 'Confused Kelvin with Celsius in T = ΔH/ΔS', elimHint: 'ΔG = ΔH − TΔS ALWAYS uses absolute temperature in Kelvin!' },
      { key: 'D', latex: '−400 K', trapReason: 'Dropped minus sign on ΔS', elimHint: 'Absolute Kelvin temperature can never be negative!' },
    ],
    correctKey: 'B',
    shortcutTip: 'SI Unit Reflex: Always convert kJ → J (×1000) and stay in Kelvin. T = (−40,000)/(−100) = 400 K.',
    feynmanPrompt: 'Why can an endothermic reaction still happen spontaneously at high temperatures?',
    hackStrategy: 'Unit Elimination',
  },
  {
    id: 'bio-genetics-trap-027',
    examTracks: ['NEET_UG', 'MCAT_PREMED', 'IB_BIOLOGY'],
    subject: 'Biology',
    chapter: 'Molecular Basis of Inheritance',
    roundTag: 'round_1_sureshot',
    avgSolveSec: 28,
    pyqWeightageScore: 9.4,
    stemLatex:
      'Which of the following statements about DNA replication in prokaryotes is NOT correct?',
    options: [
      { key: 'A', latex: 'DNA polymerase III synthesizes new strands strictly in the 5′ → 3′ direction', trapReason: 'Missed the word NOT — this statement is TRUE', elimHint: 'True NCERT fact — eliminate since question asks NOT correct.' },
      { key: 'B', latex: 'Replication is semi-conservative and bidirectional from oriC', trapReason: 'Missed the word NOT — this statement is TRUE', elimHint: 'True Meselson-Stahl fact — eliminate.' },
      { key: 'C', latex: 'Both leading and lagging strands are synthesized continuously without RNA primers', trapReason: null, elimHint: null },
      { key: 'D', latex: 'DNA ligase joins Okazaki fragments on the lagging strand', trapReason: 'Confused helicase with ligase', elimHint: 'True NCERT fact — eliminate.' },
    ],
    correctKey: 'C',
    shortcutTip: 'NOT-Trap Reflex: Circle "NOT" first! Lagging strand is ALWAYS discontinuous (Okazaki fragments) and needs RNA primase primers.',
    feynmanPrompt: 'Why must one DNA strand be replicated discontinuously in short Okazaki fragments instead of smoothly like the leading strand?',
    hackStrategy: 'Symmetry & Sign Check',
  },
  {
    id: 'sat-quad-sym-008',
    examTracks: ['SAT_DIGITAL', 'JEE_MAIN', 'IGCSE_OLEVEL'],
    subject: 'Mathematics',
    chapter: 'Quadratic Equations & Graphs',
    roundTag: 'round_1_sureshot',
    avgSolveSec: 30,
    pyqWeightageScore: 8.2,
    stemLatex:
      'The parabola y = a(x − 3)² + k passes through (1, 14) and has its vertex at (3, 2). What is the value of y when x = 5?',
    options: [
      { key: 'A', latex: '14', trapReason: null, elimHint: null },
      { key: 'B', latex: '26', trapReason: 'Assumed linear slope instead of symmetric parabola', elimHint: 'Ignores vertical axis of symmetry at x = 3.' },
      { key: 'C', latex: '−14', trapReason: 'Flipped sign across vertex x = 3', elimHint: 'Since a > 0 and k = 2, y ≥ 2 everywhere — negative is impossible!' },
      { key: 'D', latex: '2', trapReason: 'Confused x = 5 with the vertex x = 3', elimHint: 'Vertex y = 2 occurs uniquely at x = 3.' },
    ],
    correctKey: 'A',
    shortcutTip: 'Zero-Algebra Symmetry: x = 1 and x = 5 are equidistant (distance 2) from vertex x = 3, so y(5) = y(1) = 14 without even solving for a!',
    feynmanPrompt: 'Why do any two points at equal horizontal distance from the vertex of a parabola always share the exact same y-value?',
    hackStrategy: 'Symmetry & Sign Check',
  },
];

export interface SkipSkillCard {
  id: string;
  subject: string;
  examTag: string;
  prompt: string;
  recommendedAction: 'solve_now' | 'round_2' | 'instant_skip';
  topperReason: string;
  avgTimeTrapSec: number;
}

export const SKIP_SKILL_EGO_TRAPS: SkipSkillCard[] = [
  {
    id: 'skip-1',
    subject: 'Physics',
    examTag: 'JEE Main',
    prompt: 'A 4-pulley moving wedge with friction μ₁ = 0.2, μ₂ = 0.35 and spring constant k asks for exact acceleration at t = 1.7s.',
    recommendedAction: 'instant_skip',
    topperReason: 'Classic 5-minute ego trap! Same +4 marks as a 30-second Modern Physics formula question. Skip on sight in Round 1.',
    avgTimeTrapSec: 285,
  },
  {
    id: 'skip-2',
    subject: 'Chemistry',
    examTag: 'NEET UG / JEE',
    prompt: 'Which of the following species has bond order 3 and is diamagnetic: O₂⁺, N₂⁺, NO⁺, O₂²⁻?',
    recommendedAction: 'solve_now',
    topperReason: '14-electron isoelectronic sureshot (NO⁺ = 7+8−1 = 14 e⁻ → BO 3, diamagnetic). Guaranteed +4 in under 20 seconds!',
    avgTimeTrapSec: 18,
  },
  {
    id: 'skip-3',
    subject: 'Mathematics',
    examTag: 'JEE Main / AP Calc',
    prompt: 'Find the area bounded by y² = 4ax and x² = 4ay using standard definite integral setup.',
    recommendedAction: 'solve_now',
    topperReason: 'Standard textbook formula 16a²/3 — instant +4 in 15 seconds if memorized!',
    avgTimeTrapSec: 22,
  },
  {
    id: 'skip-4',
    subject: 'Mathematics',
    examTag: 'JEE Advanced',
    prompt: 'Compute the 5×5 determinant of a non-symmetric matrix with trig entries and solve for all roots in [0, 4π].',
    recommendedAction: 'instant_skip',
    topperReason: 'High calculation-error risk + 6-minute sink. Leave for Round 3 only if extra time remains.',
    avgTimeTrapSec: 340,
  },
  {
    id: 'skip-5',
    subject: 'Physics',
    examTag: 'JEE / AP Physics',
    prompt: 'A circuit with 3 resistors and 2 ideal batteries asks for current through the central branch via Kirchhoff loop equations.',
    recommendedAction: 'round_2',
    topperReason: 'Very solvable via Nodal Analysis in ~90s, but skip during the <45s Round 1 sweep and lock it cleanly in Round 2.',
    avgTimeTrapSec: 95,
  },
];

export interface SpotErrorCard {
  id: string;
  subject: string;
  title: string;
  question: string;
  steps: string[];
  flawedStepIndex: number;
  fixExplanation: string;
}

export const SPOT_THE_ERROR_CARDS: SpotErrorCard[] = [
  {
    id: 'err-1',
    subject: 'Physics · Kinematics',
    title: 'Free-Fall Velocity Sign Slip',
    question: 'A ball is thrown upward at u = 20 m/s from a 25 m tower (g = 10 m/s²). Find time to hit the ground.',
    steps: [
      'Step 1: Take upward direction as positive (+y), so u = +20 m/s and a = −10 m/s².',
      'Step 2: Use displacement equation s = ut + ½at².',
      'Step 3: Substitute s = +25 m, giving 25 = 20t − 5t².',
      'Step 4: Simplify to t² − 4t + 5 = 0 and solve for t.',
    ],
    flawedStepIndex: 2,
    fixExplanation: 'Since upward is +y and the ground is 25 m BELOW the launch point, displacement s MUST be −25 m (giving t² − 4t − 5 = 0 ⇒ t = 5 s)!',
  },
  {
    id: 'err-2',
    subject: 'Chemistry · Chemical Kinetics',
    title: 'First-Order Half-Life Trap',
    question: 'A first-order reaction is 75% complete in 40 minutes. Find the time for 87.5% completion.',
    steps: [
      'Step 1: 75% completion means 25% (= 1/4 = (1/2)²) remains ⇒ 2 half-lives elapsed.',
      'Step 2: Therefore t½ = 40 / 2 = 20 minutes.',
      'Step 3: 87.5% completion means 12.5% (= 1/8) remains ⇒ 4 half-lives elapsed.',
      'Step 4: Time required = 4 × 20 = 80 minutes.',
    ],
    flawedStepIndex: 2,
    fixExplanation: '1/8 = (1/2)³, which is 3 half-lives (NOT 4)! Correct time = 3 × 20 = 60 minutes.',
  },
  {
    id: 'err-3',
    subject: 'Mathematics · Logarithms',
    title: 'Extraneous Domain Root Slip',
    question: 'Solve log₂(x − 2) + log₂(x − 3) = 1.',
    steps: [
      'Step 1: Combine logs using product rule: log₂((x − 2)(x − 3)) = 1.',
      'Step 2: Convert to exponential form: x² − 5x + 6 = 2 ⇒ x² − 5x + 4 = 0.',
      'Step 3: Factor the quadratic: (x − 4)(x − 1) = 0.',
      'Step 4: Therefore both x = 4 and x = 1 are valid solutions.',
    ],
    flawedStepIndex: 3,
    fixExplanation: 'Domain requires x − 3 > 0 ⇒ x > 3. Plugging x = 1 makes log₂(−1) undefined! Only x = 4 is valid.',
  },
];

export interface DesiMnemonicItem {
  id: string;
  subject: 'Chemistry' | 'Biology' | 'Physics' | 'Mathematics';
  topic: string;
  language: 'Hinglish' | 'English';
  mnemonic: string;
  decoding: string;
  upvotes: number;
}

export const DESI_MNEMONIC_VAULT: DesiMnemonicItem[] = [
  {
    id: 'mn-1',
    subject: 'Chemistry',
    topic: 'Electrochemical Series (Reactivity)',
    language: 'Hinglish',
    mnemonic: 'Li K Ba Sr Ca Na Mg Al — "Likhe Baap Sarkar Ka Naam Maange Ali"',
    decoding: 'Li > K > Ba > Sr > Ca > Na > Mg > Al (decreasing standard oxidation potential)',
    upvotes: 412,
  },
  {
    id: 'mn-2',
    subject: 'Chemistry',
    topic: 'Spectrochemical Series (Strong Field Ligands)',
    language: 'Hinglish',
    mnemonic: 'I Br S Cl F OH C₂O₄ H₂O — "Isko Barbaad Sare Clorine Faltu OH Water"',
    decoding: 'I⁻ < Br⁻ < SCN⁻ < Cl⁻ < F⁻ < OH⁻ < C₂O₄²⁻ < H₂O < NH₃ < en < CN⁻ < CO',
    upvotes: 389,
  },
  {
    id: 'mn-3',
    subject: 'Biology',
    topic: 'Essential Amino Acids (NEET / MCAT)',
    language: 'English',
    mnemonic: 'PVT TIM HALL',
    decoding: 'Phenylalanine, Valine, Threonine, Tryptophan, Isoleucine, Methionine, Histidine, Arginine, Leucine, Lysine',
    upvotes: 528,
  },
  {
    id: 'mn-4',
    subject: 'Physics',
    topic: 'Electromagnetic Spectrum (Increasing Frequency)',
    language: 'Hinglish',
    mnemonic: 'R M I V U X G — "Raju Mama I Love U X-ray Girl"',
    decoding: 'Radio < Microwave < Infrared < Visible < UV < X-ray < Gamma (wavelength ↓, energy ↑)',
    upvotes: 465,
  },
  {
    id: 'mn-5',
    subject: 'Mathematics',
    topic: 'ILATE Rule for Integration by Parts',
    language: 'English',
    mnemonic: 'I-L-A-T-E (Pick first function u in this exact priority)',
    decoding: 'Inverse Trig → Logarithmic → Algebraic → Trigonometric → Exponential',
    upvotes: 344,
  },
];

export interface FormulaIntuitionCard {
  id: string;
  subject: 'Physics' | 'Chemistry' | 'Mathematics' | 'Biology';
  chapter: string;
  formulaTitle: string;
  formulaExpr: string;
  derivation3Lines: [string, string, string];
  examTrap: string;
}

export const FORMULA_INTUITION_CARDS: FormulaIntuitionCard[] = [
  {
    id: 'fi-1',
    subject: 'Physics',
    chapter: 'Electrostatics & Capacitors',
    formulaTitle: 'Series Dielectric Capacitor',
    formulaExpr: 'C_eq = ε₀A / (t₁/K₁ + t₂/K₂ + d_air)',
    derivation3Lines: [
      '1. Potential drop across each slab adds up: V = E₁t₁ + E₂t₂ = (σ/ε₀)(t₁/K₁ + t₂/K₂).',
      '2. Since σ = Q/A, we get V = (Q / ε₀A) · (t₁/K₁ + t₂/K₂).',
      '3. C_eq = Q/V directly flips this into ε₀A / Σ(tᵢ/Kᵢ) — effective air thickness shrinks by Kᵢ!',
    ],
    examTrap: 'Never average K₁ and K₂ in series; dividing thickness by K handles any number of slabs.',
  },
  {
    id: 'fi-2',
    subject: 'Physics',
    chapter: 'Modern Physics',
    formulaTitle: 'De Broglie Wavelength of Accelerated e⁻',
    formulaExpr: 'λ ≈ 12.27 / √V  Å',
    derivation3Lines: [
      '1. Kinetic energy gained across potential V is K = eV ⇒ momentum p = √(2meV).',
      '2. Plug into λ = h/p = h / √(2meV).',
      '3. Constants h / √(2me) evaluate directly to 12.27 Å·√V (for electrons only!).',
    ],
    examTrap: 'Do NOT use 12.27/√V for protons or alpha particles — mass m changes by 1836×!',
  },
  {
    id: 'fi-3',
    subject: 'Chemistry',
    chapter: 'Electrochemistry',
    formulaTitle: 'Nernst Equation at 298 K',
    formulaExpr: 'E_cell = E°_cell − (0.0591 / n) log₁₀(Q)',
    derivation3Lines: [
      '1. Free energy relation: ΔG = ΔG° + RT ln(Q).',
      '2. Substitute ΔG = −nFE and divide every term by −nF.',
      '3. At 298 K, 2.303 RT/F = 0.0591 V, giving E = E° − (0.0591/n) log Q.',
    ],
    examTrap: 'Always count net electrons transferred (n) in the BALANCED redox equation, not individual half-cells.',
  },
  {
    id: 'fi-4',
    subject: 'Mathematics',
    chapter: '3D Geometry',
    formulaTitle: 'Shortest Distance Between Skew Lines',
    formulaExpr: 'd = | (a₂ − a₁) · (b₁ × b₂) | / | b₁ × b₂ |',
    derivation3Lines: [
      '1. Vector n = b₁ × b₂ is mutually perpendicular to both skew lines.',
      '2. Vector (a₂ − a₁) joins any point on Line 1 to any point on Line 2.',
      '3. Shortest distance is simply the scalar projection of (a₂ − a₁) onto unit normal n̂.',
    ],
    examTrap: 'If b₁ × b₂ = 0, the lines are PARALLEL — use |(a₂ − a₁) × b| / |b| instead!',
  },
];

export interface SyllabusRoiBenchmark {
  id: string;
  subject: 'Physics' | 'Chemistry' | 'Mathematics' | 'Biology';
  chapter: string;
  pyqWeightageMarks: number;
  avgMasteryHours: number;
  baselineErrorRate: number; // 0-1
  examTracks: string[];
}

export const SYLLABUS_ROI_BENCHMARKS: SyllabusRoiBenchmark[] = [
  { id: 'roi-1', subject: 'Physics', chapter: 'Modern Physics & Semiconductors', pyqWeightageMarks: 12, avgMasteryHours: 1.5, baselineErrorRate: 0.72, examTracks: ['JEE', 'NEET', 'AP'] },
  { id: 'roi-2', subject: 'Chemistry', chapter: 'Coordination Compounds', pyqWeightageMarks: 12, avgMasteryHours: 2.0, baselineErrorRate: 0.68, examTracks: ['JEE', 'NEET', 'IB'] },
  { id: 'roi-3', subject: 'Mathematics', chapter: '3D Geometry & Vectors', pyqWeightageMarks: 12, avgMasteryHours: 2.2, baselineErrorRate: 0.65, examTracks: ['JEE', 'IB'] },
  { id: 'roi-4', subject: 'Physics', chapter: 'Current Electricity & Capacitors', pyqWeightageMarks: 8, avgMasteryHours: 1.8, baselineErrorRate: 0.60, examTracks: ['JEE', 'NEET', 'AP'] },
  { id: 'roi-5', subject: 'Biology', chapter: 'Molecular Basis of Inheritance', pyqWeightageMarks: 16, avgMasteryHours: 2.5, baselineErrorRate: 0.58, examTracks: ['NEET', 'MCAT'] },
  { id: 'roi-6', subject: 'Chemistry', chapter: 'Chemical Bonding & VSEPR', pyqWeightageMarks: 12, avgMasteryHours: 2.0, baselineErrorRate: 0.55, examTracks: ['JEE', 'NEET', 'MCAT'] },
  { id: 'roi-7', subject: 'Mathematics', chapter: 'Matrices & Determinants', pyqWeightageMarks: 8, avgMasteryHours: 1.6, baselineErrorRate: 0.52, examTracks: ['JEE', 'SAT', 'IB'] },
  { id: 'roi-8', subject: 'Physics', chapter: 'Thermodynamics & KTG', pyqWeightageMarks: 8, avgMasteryHours: 2.0, baselineErrorRate: 0.54, examTracks: ['JEE', 'NEET', 'AP', 'MCAT'] },
];

export interface ExamFormRadarItem {
  id: string;
  exam: string;
  region: string;
  milestone: string;
  targetDateIso: string;
  status: 'Open Soon' | 'Active Window' | 'Upcoming';
}

export const GLOBAL_EXAM_FORM_RADAR: ExamFormRadarItem[] = [
  { id: 'ef-1', exam: 'JEE Main 2027 (Session 1)', region: 'India (NTA)', milestone: 'Exam Window & Admit Card', targetDateIso: '2027-01-22', status: 'Active Window' },
  { id: 'ef-2', exam: 'NEET UG 2027', region: 'India (NTA)', milestone: 'Registration & City Intimation', targetDateIso: '2027-05-02', status: 'Upcoming' },
  { id: 'ef-3', exam: 'Digital SAT Spring 2027', region: 'Global (College Board)', milestone: 'Registration Deadline', targetDateIso: '2027-03-13', status: 'Open Soon' },
  { id: 'ef-4', exam: 'AP STEM Exams 2027', region: 'Global (College Board)', milestone: 'AP Physics / Calc / Chem Exams', targetDateIso: '2027-05-10', status: 'Upcoming' },
  { id: 'ef-5', exam: 'MCAT 2027 Spring Cycle', region: 'US / Canada / Global', milestone: 'AAMC Test Window', targetDateIso: '2027-04-17', status: 'Open Soon' },
];
