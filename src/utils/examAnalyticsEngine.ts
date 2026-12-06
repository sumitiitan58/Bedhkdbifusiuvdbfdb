export type ExamTrackType = 'JEE' | 'NEET';
export type PaperDifficulty = 'Easy' | 'Moderate' | 'Tough';
export type ExamCategoryType = 'General' | 'EWS' | 'OBC-NCL' | 'SC' | 'ST';
export type YieldTier = 'high-yield' | 'moderate' | 'skippable';

export interface CollegePrediction {
  institute: string;
  program: string;
  tier: 'Dream' | 'Target' | 'Safe';
  typicalClosingRank: string;
  quota: string;
}

export interface RankPredictionResult {
  exam: ExamTrackType;
  marks: number;
  maxMarks: number;
  effectiveMarks: number;
  percentile: number;
  airEstimate: number;
  airMin: number;
  airMax: number;
  categoryRankEstimate: number;
  qualified: boolean;
  qualifyingNote: string;
  colleges: CollegePrediction[];
  curvePoints: Array<{ marks: number; percentile: number }>;
}

export interface ChapterWeightageEntry {
  id: string;
  exam: ExamTrackType;
  subject: 'Physics' | 'Chemistry' | 'Mathematics' | 'Biology';
  chapterName: string;
  classLevel: 'Class 11' | 'Class 12';
  avgQuestions: number;
  weightagePct: number;
  expectedMarks: number;
  effort: 'Low' | 'Medium' | 'High';
  yieldTier: YieldTier;
  strategyNote: string;
}

const JEE_ANCHORS: Array<[number, number]> = [
  [0, 12.0],
  [20, 42.5],
  [40, 64.0],
  [60, 78.2],
  [80, 86.5],
  [100, 91.8],
  [120, 95.1],
  [140, 97.1],
  [160, 98.35],
  [180, 99.05],
  [200, 99.48],
  [220, 99.72],
  [240, 99.88],
  [265, 99.96],
  [285, 99.992],
  [300, 100.0],
];

const NEET_ANCHORS: Array<[number, number]> = [
  [0, 8.0],
  [100, 32.0],
  [165, 50.0],
  [250, 61.5],
  [350, 72.0],
  [420, 79.8],
  [480, 85.8],
  [530, 90.4],
  [575, 94.1],
  [610, 96.6],
  [640, 98.45],
  [665, 99.32],
  [685, 99.78],
  [700, 99.94],
  [715, 99.992],
  [720, 99.999],
];

const CATEGORY_RANK_MULTIPLIER: Record<ExamCategoryType, number> = {
  General: 1.0,
  EWS: 0.16,
  'OBC-NCL': 0.34,
  SC: 0.11,
  ST: 0.055,
};

function interpolateCurve(anchors: Array<[number, number]>, value: number): number {
  if (value <= anchors[0][0]) return anchors[0][1];
  if (value >= anchors[anchors.length - 1][0]) return anchors[anchors.length - 1][1];
  for (let i = 0; i < anchors.length - 1; i += 1) {
    const [x0, y0] = anchors[i];
    const [x1, y1] = anchors[i + 1];
    if (value >= x0 && value <= x1) {
      const ratio = (value - x0) / (x1 - x0);
      return y0 + ratio * (y1 - y0);
    }
  }
  return anchors[anchors.length - 1][1];
}

function getJeeColleges(air: number, category: ExamCategoryType): CollegePrediction[] {
  const effectiveAir =
    category === 'General'
      ? air
      : category === 'EWS'
        ? Math.round(air * 0.85)
        : category === 'OBC-NCL'
          ? Math.round(air * 0.72)
          : category === 'SC'
            ? Math.round(air * 0.42)
            : Math.round(air * 0.3);

  if (effectiveAir <= 3500) {
    return [
      { institute: 'NIT Trichy / Surathkal / Warangal', program: 'B.Tech Computer Science (CSE)', tier: 'Safe', typicalClosingRank: 'AIR 1,200 – 4,200', quota: 'All India (OS)' },
      { institute: 'IIIT Hyderabad / IIIT Allahabad', program: 'B.Tech CSE / IT', tier: 'Target', typicalClosingRank: 'AIR 1,800 – 5,800', quota: 'All India' },
      { institute: 'MNNIT Allahabad / MNIT Jaipur', program: 'B.Tech CSE / ECE', tier: 'Safe', typicalClosingRank: 'AIR 4,500 – 9,500', quota: 'OS / HS' },
      { institute: 'Top 7 IITs (via JEE Advanced)', program: 'Strong JEE Adv Top-2000 Trajectory', tier: 'Dream', typicalClosingRank: 'Adv AIR < 2,500', quota: 'All India' },
    ];
  }
  if (effectiveAir <= 14000) {
    return [
      { institute: 'NIT Trichy / Surathkal / Warangal', program: 'ECE / EEE / Mechanical', tier: 'Target', typicalClosingRank: 'AIR 5,500 – 15,000', quota: 'All India (OS)' },
      { institute: 'NIT Rourkela / Calicut / Jaipur', program: 'CSE / ECE / AI', tier: 'Safe', typicalClosingRank: 'AIR 7,000 – 17,000', quota: 'OS / HS' },
      { institute: 'IIIT Bangalore / IIIT Delhi / DTU', program: 'CSE / Data Science / ECE', tier: 'Safe', typicalClosingRank: 'AIR 8,500 – 19,000', quota: 'All India / JAC' },
      { institute: 'IITs (via JEE Advanced)', program: 'Core Engineering & Interdisciplinary', tier: 'Dream', typicalClosingRank: 'Adv AIR 4,000 – 10,000', quota: 'All India' },
    ];
  }
  if (effectiveAir <= 40000) {
    return [
      { institute: 'NIT Silchar / Patna / Raipur / Hamirpur', program: 'ECE / Electrical / Mechanical', tier: 'Safe', typicalClosingRank: 'AIR 18,000 – 42,000', quota: 'OS / HS' },
      { institute: 'IIIT Lucknow / Gwalior / Jabalpur', program: 'IT / ECE / Smart Mfg', tier: 'Target', typicalClosingRank: 'AIR 16,000 – 36,000', quota: 'All India' },
      { institute: 'BIT Mesra / PEC Chandigarh', program: 'ECE / Mechanical / Chemical', tier: 'Safe', typicalClosingRank: 'AIR 24,000 – 48,000', quota: 'All India' },
      { institute: 'Top NITs (Trichy/Warangal)', program: 'Chemical / Metallurgy / Civil', tier: 'Dream', typicalClosingRank: 'AIR 22,000 – 35,000', quota: 'OS / HS' },
    ];
  }
  if (effectiveAir <= 95000) {
    return [
      { institute: 'Newer IIITs (Pune, Nagpur, Bhopal, Kota)', program: 'CSE / ECE (CSAB Special Rounds)', tier: 'Target', typicalClosingRank: 'AIR 38,000 – 78,000', quota: 'All India (CSAB)' },
      { institute: 'North-East NITs (Agartala, Manipur, Meghalaya)', program: 'Electrical / Civil / Mechanical', tier: 'Safe', typicalClosingRank: 'AIR 55,000 – 98,000', quota: 'OS / CSAB' },
      { institute: 'Top GFTIs (IIEST, BIT Mesra, HBTU)', program: 'Core Engineering Branches', tier: 'Safe', typicalClosingRank: 'AIR 48,000 – 1,05,000', quota: 'JoSAA / CSAB' },
    ];
  }
  return [
    { institute: 'State Engineering Colleges (MHT-CET / WBJEE / JAC / BCECE)', program: 'CSE / IT / ECE via State Counselling', tier: 'Safe', typicalClosingRank: 'AIR 95,000 – 2,50,000', quota: 'Home State' },
    { institute: 'GFTIs (CSAB Special Rounds)', program: 'Core / Production / Biotech', tier: 'Target', typicalClosingRank: 'AIR 90,000 – 1,80,000', quota: 'CSAB' },
    { institute: 'Private Deemed Universities (VIT, Manipal, Thapar)', program: 'B.Tech CSE / ECE', tier: 'Safe', typicalClosingRank: 'Exam / Merit Based', quota: 'All India' },
  ];
}

function getNeetColleges(air: number, category: ExamCategoryType): CollegePrediction[] {
  const effectiveAir =
    category === 'General'
      ? air
      : category === 'EWS'
        ? Math.round(air * 0.9)
        : category === 'OBC-NCL'
          ? Math.round(air * 0.88)
          : category === 'SC'
            ? Math.round(air * 0.35)
            : Math.round(air * 0.25);

  if (effectiveAir <= 1500) {
    return [
      { institute: 'AIIMS New Delhi / AIIMS Jodhpur / AIIMS Bhubaneswar', program: 'MBBS (Central Institute)', tier: 'Dream', typicalClosingRank: 'AIR 50 – 1,600', quota: 'AIQ 100%' },
      { institute: 'MAMC Delhi / VMMC Safdarjung / JIPMER Puducherry', program: 'MBBS (Premier Govt)', tier: 'Safe', typicalClosingRank: 'AIR 100 – 1,800', quota: 'AIQ / DU' },
      { institute: 'IMS-BHU / KGMU Lucknow / Seth GS Mumbai', program: 'MBBS (Top Govt)', tier: 'Safe', typicalClosingRank: 'AIR 800 – 2,600', quota: 'AIQ 15%' },
    ];
  }
  if (effectiveAir <= 12000) {
    return [
      { institute: 'Newer AIIMS (Patna, Rishikesh, Nagpur, Raipur, Bhopal)', program: 'MBBS', tier: 'Target', typicalClosingRank: 'AIR 1,500 – 6,500', quota: 'AIQ 100%' },
      { institute: 'Top State Govt Medical Colleges (PMCH, SMS Jaipur, BJMC)', program: 'MBBS (Govt Seat)', tier: 'Safe', typicalClosingRank: 'AIR 4,500 – 14,000', quota: 'AIQ 15% & State 85%' },
      { institute: 'AFMC Pune / ESIC Medical Colleges', program: 'MBBS', tier: 'Safe', typicalClosingRank: 'AIR 6,000 – 16,000', quota: 'All India' },
    ];
  }
  if (effectiveAir <= 28000) {
    return [
      { institute: 'All-India Quota (15%) Govt Medical Colleges', program: 'MBBS (Round 2 / Mop-Up)', tier: 'Target', typicalClosingRank: 'AIR 14,000 – 26,500', quota: 'AIQ 15%' },
      { institute: 'State Quota (85%) Govt Medical Colleges', program: 'MBBS (Home State Seat)', tier: 'Safe', typicalClosingRank: 'AIR 18,000 – 34,000', quota: 'State 85%' },
      { institute: 'Top Govt Dental Colleges (MAIDS Delhi, GDC Mumbai)', program: 'BDS (Govt Seat)', tier: 'Safe', typicalClosingRank: 'AIR 22,000 – 45,000', quota: 'AIQ / State' },
    ];
  }
  if (effectiveAir <= 85000) {
    return [
      { institute: 'Low-Cutoff State Quota Govt Colleges (MP, WB, MH, KA, NE)', program: 'MBBS (State Domicile)', tier: 'Dream', typicalClosingRank: 'AIR 30,000 – 65,000', quota: 'State 85%' },
      { institute: 'Semi-Govt / Private Medical Colleges (KMC Manipal, St. Johns)', program: 'MBBS (Merit Quota)', tier: 'Target', typicalClosingRank: 'AIR 35,000 – 95,000', quota: 'Deemed / State' },
      { institute: 'Govt Dental (BDS) & Top BAMS / BHMS Colleges', program: 'BDS / AYUSH (Govt)', tier: 'Safe', typicalClosingRank: 'AIR 40,000 – 1,10,000', quota: 'AACCC / State' },
    ];
  }
  return [
    { institute: 'Deemed University Medical Colleges (MCC Counselling)', program: 'MBBS (Management Quota)', tier: 'Target', typicalClosingRank: 'AIR 90,000 – 3,50,000', quota: 'MCC Deemed' },
    { institute: 'Private / State AYUSH & Dental Colleges', program: 'BDS / BAMS / BHMS / BVSc', tier: 'Safe', typicalClosingRank: 'AIR 85,000 – 2,80,000', quota: 'State / AACCC' },
  ];
}

export function predictExamPerformance(params: {
  exam: ExamTrackType;
  marks: number;
  difficulty: PaperDifficulty;
  category: ExamCategoryType;
}): RankPredictionResult {
  const { exam, difficulty, category } = params;
  const maxMarks = exam === 'JEE' ? 300 : 720;
  const clampedMarks = Math.max(0, Math.min(maxMarks, Math.round(params.marks)));

  // Shift difficulty adjustment: a Tough paper yields higher percentile for the same raw score
  const diffShift =
    exam === 'JEE'
      ? difficulty === 'Tough'
        ? 14
        : difficulty === 'Easy'
          ? -14
          : 0
      : difficulty === 'Tough'
        ? 22
        : difficulty === 'Easy'
          ? -18
          : 0;

  const effectiveMarks = Math.max(0, Math.min(maxMarks, clampedMarks + diffShift));
  const anchors = exam === 'JEE' ? JEE_ANCHORS : NEET_ANCHORS;
  const rawPct = interpolateCurve(anchors, effectiveMarks);
  const percentile = Number(Math.min(100, Math.max(0, rawPct)).toFixed(2));

  const totalCandidates = exam === 'JEE' ? 1_450_000 : 2_350_000;
  const airEstimate = Math.max(1, Math.round(((100 - percentile) / 100) * totalCandidates));
  const spread = Math.max(15, Math.round(airEstimate * 0.11));
  const airMin = Math.max(1, airEstimate - spread);
  const airMax = Math.min(totalCandidates, airEstimate + spread);
  const categoryRankEstimate = Math.max(
    1,
    Math.round(airEstimate * CATEGORY_RANK_MULTIPLIER[category])
  );

  let qualified = false;
  let qualifyingNote = '';

  if (exam === 'JEE') {
    const cutoffPct =
      category === 'General'
        ? 93.2
        : category === 'EWS'
          ? 81.3
          : category === 'OBC-NCL'
            ? 79.7
            : category === 'SC'
              ? 60.1
              : 46.7;
    qualified = percentile >= cutoffPct;
    qualifyingNote = qualified
      ? `Qualified for JEE Advanced (${category} cutoff ~${cutoffPct}%ile)`
      : `Below expected JEE Advanced cutoff (~${cutoffPct}%ile for ${category})`;
  } else {
    const cutoffMarks = category === 'General' || category === 'EWS' ? 164 : 129;
    qualified = clampedMarks >= cutoffMarks;
    qualifyingNote = qualified
      ? clampedMarks >= 615
        ? `Strong Govt MBBS Contender (${category})`
        : `NEET Qualified (cutoff ~${cutoffMarks}/720 for ${category})`
      : `Below NEET qualifying cutoff (~${cutoffMarks}/720 for ${category})`;
  }

  const colleges =
    exam === 'JEE'
      ? getJeeColleges(airEstimate, category)
      : getNeetColleges(airEstimate, category);

  const curvePoints = anchors.map(([m, p]) => ({ marks: m, percentile: Number(p.toFixed(2)) }));

  return {
    exam,
    marks: clampedMarks,
    maxMarks,
    effectiveMarks,
    percentile,
    airEstimate,
    airMin,
    airMax,
    categoryRankEstimate,
    qualified,
    qualifyingNote,
    colleges,
    curvePoints,
  };
}

export const CHAPTER_WEIGHTAGE_CATALOG: ChapterWeightageEntry[] = [
  // ===================== JEE PHYSICS =====================
  { id: 'jw-phy-1', exam: 'JEE', subject: 'Physics', chapterName: 'Modern Physics (Dual Nature, Atoms & Nuclei)', classLevel: 'Class 12', avgQuestions: 3.4, weightagePct: 11.3, expectedMarks: 14, effort: 'Low', yieldTier: 'high-yield', strategyNote: 'Highest ROI in JEE Physics — direct formula questions every single shift.' },
  { id: 'jw-phy-2', exam: 'JEE', subject: 'Physics', chapterName: 'Current Electricity', classLevel: 'Class 12', avgQuestions: 2.8, weightagePct: 9.3, expectedMarks: 11, effort: 'Low', yieldTier: 'high-yield', strategyNote: 'Guaranteed 2–3 questions on circuits, bridges, and meters.' },
  { id: 'jw-phy-3', exam: 'JEE', subject: 'Physics', chapterName: 'Electrostatics & Capacitance', classLevel: 'Class 12', avgQuestions: 2.6, weightagePct: 8.7, expectedMarks: 10, effort: 'Medium', yieldTier: 'high-yield', strategyNote: 'Core Gauss Law, dipole, and capacitor networks appear consistently.' },
  { id: 'jw-phy-4', exam: 'JEE', subject: 'Physics', chapterName: 'Moving Charges & Magnetism', classLevel: 'Class 12', avgQuestions: 2.1, weightagePct: 7.0, expectedMarks: 8, effort: 'Medium', yieldTier: 'high-yield', strategyNote: 'Biot-Savart, Ampere Law & force on moving charge are high-frequency.' },
  { id: 'jw-phy-5', exam: 'JEE', subject: 'Physics', chapterName: 'Ray Optics & Optical Instruments', classLevel: 'Class 12', avgQuestions: 2.2, weightagePct: 7.3, expectedMarks: 9, effort: 'Medium', yieldTier: 'high-yield', strategyNote: 'Lens maker, prism & total internal reflection give reliable marks.' },
  { id: 'jw-phy-6', exam: 'JEE', subject: 'Physics', chapterName: 'Thermodynamics & KTG', classLevel: 'Class 11', avgQuestions: 2.3, weightagePct: 7.7, expectedMarks: 9, effort: 'Low', yieldTier: 'high-yield', strategyNote: 'Double advantage: overlaps directly with Physical Chemistry.' },
  { id: 'jw-phy-7', exam: 'JEE', subject: 'Physics', chapterName: 'Gravitation', classLevel: 'Class 11', avgQuestions: 1.7, weightagePct: 5.7, expectedMarks: 7, effort: 'Low', yieldTier: 'high-yield', strategyNote: 'Short chapter, formula-driven orbital velocity & g-variation questions.' },
  { id: 'jw-phy-8', exam: 'JEE', subject: 'Physics', chapterName: 'Semiconductors & Logic Gates', classLevel: 'Class 12', avgQuestions: 1.6, weightagePct: 5.3, expectedMarks: 6, effort: 'Low', yieldTier: 'high-yield', strategyNote: '1 guaranteed easy question per shift — never skip.' },
  { id: 'jw-phy-9', exam: 'JEE', subject: 'Physics', chapterName: 'Kinematics (1D & 2D)', classLevel: 'Class 11', avgQuestions: 1.6, weightagePct: 5.3, expectedMarks: 6, effort: 'Medium', yieldTier: 'moderate', strategyNote: 'Graph & projectile numericals; builds foundation for mechanics.' },
  { id: 'jw-phy-10', exam: 'JEE', subject: 'Physics', chapterName: 'EMI & Alternating Current', classLevel: 'Class 12', avgQuestions: 1.8, weightagePct: 6.0, expectedMarks: 7, effort: 'Medium', yieldTier: 'moderate', strategyNote: 'LCR resonance and Faraday induction are predictable once practiced.' },
  { id: 'jw-phy-11', exam: 'JEE', subject: 'Physics', chapterName: 'Rotational Motion', classLevel: 'Class 11', avgQuestions: 1.5, weightagePct: 5.0, expectedMarks: 6, effort: 'High', yieldTier: 'moderate', strategyNote: 'Do Moment of Inertia & Angular Momentum; skip ultra-complex rolling traps if short on time.' },
  { id: 'jw-phy-12', exam: 'JEE', subject: 'Physics', chapterName: 'Mechanical Properties of Fluids', classLevel: 'Class 11', avgQuestions: 0.8, weightagePct: 2.7, expectedMarks: 3, effort: 'High', yieldTier: 'skippable', strategyNote: 'Low weightage vs length — only revise Bernoulli & surface tension formulas if rushed.' },
  { id: 'jw-phy-13', exam: 'JEE', subject: 'Physics', chapterName: 'Magnetism & Matter', classLevel: 'Class 12', avgQuestions: 0.6, weightagePct: 2.0, expectedMarks: 2, effort: 'Low', yieldTier: 'skippable', strategyNote: 'Reduced syllabus; quick 30-min formula read suffices, skip deep derivations.' },

  // ===================== JEE CHEMISTRY =====================
  { id: 'jw-chem-1', exam: 'JEE', subject: 'Chemistry', chapterName: 'Coordination Compounds', classLevel: 'Class 12', avgQuestions: 2.8, weightagePct: 9.3, expectedMarks: 11, effort: 'Low', yieldTier: 'high-yield', strategyNote: 'CFT, magnetic moment & isomerism guarantee 2–3 direct questions.' },
  { id: 'jw-chem-2', exam: 'JEE', subject: 'Chemistry', chapterName: 'Chemical Bonding & Molecular Structure', classLevel: 'Class 11', avgQuestions: 2.6, weightagePct: 8.7, expectedMarks: 10, effort: 'Medium', yieldTier: 'high-yield', strategyNote: 'VSEPR, MOT & dipole moment form the backbone of Inorganic Chemistry.' },
  { id: 'jw-chem-3', exam: 'JEE', subject: 'Chemistry', chapterName: 'General Organic Chemistry (GOC & Isomerism)', classLevel: 'Class 11', avgQuestions: 2.5, weightagePct: 8.3, expectedMarks: 10, effort: 'Medium', yieldTier: 'high-yield', strategyNote: 'Acid-base strength, stability & isomerism unlock the entire Organic section.' },
  { id: 'jw-chem-4', exam: 'JEE', subject: 'Chemistry', chapterName: 'Aldehydes, Ketones & Carboxylic Acids', classLevel: 'Class 12', avgQuestions: 2.2, weightagePct: 7.3, expectedMarks: 9, effort: 'Medium', yieldTier: 'high-yield', strategyNote: 'Named reactions (Aldol, Cannizzaro, Haloform) appear in nearly every paper.' },
  { id: 'jw-chem-5', exam: 'JEE', subject: 'Chemistry', chapterName: 'd & f Block Elements', classLevel: 'Class 12', avgQuestions: 2.0, weightagePct: 6.7, expectedMarks: 8, effort: 'Low', yieldTier: 'high-yield', strategyNote: 'Pure NCERT trends + KMnO4/K2Cr2O7 reactions — super high ROI.' },
  { id: 'jw-chem-6', exam: 'JEE', subject: 'Chemistry', chapterName: 'Solutions & Electrochemistry', classLevel: 'Class 12', avgQuestions: 2.4, weightagePct: 8.0, expectedMarks: 10, effort: 'Medium', yieldTier: 'high-yield', strategyNote: 'Nernst equation & colligative properties dominate Numerical Value section.' },
  { id: 'jw-chem-7', exam: 'JEE', subject: 'Chemistry', chapterName: 'Biomolecules', classLevel: 'Class 12', avgQuestions: 1.5, weightagePct: 5.0, expectedMarks: 6, effort: 'Low', yieldTier: 'high-yield', strategyNote: 'Compact NCERT chapter giving guaranteed 1–2 easy questions.' },
  { id: 'jw-chem-8', exam: 'JEE', subject: 'Chemistry', chapterName: 'Chemical Kinetics', classLevel: 'Class 12', avgQuestions: 1.5, weightagePct: 5.0, expectedMarks: 6, effort: 'Low', yieldTier: 'moderate', strategyNote: 'First-order half-life and Arrhenius plots are fast and scoring.' },
  { id: 'jw-chem-9', exam: 'JEE', subject: 'Chemistry', chapterName: 'Ionic Equilibrium', classLevel: 'Class 11', avgQuestions: 0.9, weightagePct: 3.0, expectedMarks: 4, effort: 'High', yieldTier: 'skippable', strategyNote: 'High calculation complexity for 1 question; skip buffer derivations if short on time.' },
  { id: 'jw-chem-10', exam: 'JEE', subject: 'Chemistry', chapterName: 'Salt Analysis (Practical Chemistry)', classLevel: 'Class 12', avgQuestions: 0.7, weightagePct: 2.3, expectedMarks: 3, effort: 'High', yieldTier: 'skippable', strategyNote: 'Heavy memorization with low predictable return — do only top 10 confirmatory tests.' },

  // ===================== JEE MATHEMATICS =====================
  { id: 'jw-math-1', exam: 'JEE', subject: 'Mathematics', chapterName: 'Vectors & 3D Geometry', classLevel: 'Class 12', avgQuestions: 3.8, weightagePct: 12.7, expectedMarks: 15, effort: 'Low', yieldTier: 'high-yield', strategyNote: '#1 highest-ROI unit in JEE Math — shortest distance, line/plane & scalar triple product.' },
  { id: 'jw-math-2', exam: 'JEE', subject: 'Mathematics', chapterName: 'Matrices & Determinants', classLevel: 'Class 12', avgQuestions: 2.5, weightagePct: 8.3, expectedMarks: 10, effort: 'Low', yieldTier: 'high-yield', strategyNote: 'System of linear equations & adjoint properties guarantee 2+ solvable questions.' },
  { id: 'jw-math-3', exam: 'JEE', subject: 'Mathematics', chapterName: 'Sequence & Series', classLevel: 'Class 11', avgQuestions: 2.1, weightagePct: 7.0, expectedMarks: 8, effort: 'Low', yieldTier: 'high-yield', strategyNote: 'AP/GP, telescoping sums & AM-GM inequalities are quick wins.' },
  { id: 'jw-math-4', exam: 'JEE', subject: 'Mathematics', chapterName: 'Binomial Theorem', classLevel: 'Class 11', avgQuestions: 1.8, weightagePct: 6.0, expectedMarks: 7, effort: 'Low', yieldTier: 'high-yield', strategyNote: 'General term, remainder problems & coefficient identities repeat every year.' },
  { id: 'jw-math-5', exam: 'JEE', subject: 'Mathematics', chapterName: 'Definite Integration & Area Under Curves', classLevel: 'Class 12', avgQuestions: 2.6, weightagePct: 8.7, expectedMarks: 10, effort: 'Medium', yieldTier: 'high-yield', strategyNote: 'King property, Leibniz rule & bounded area yield consistent marks.' },
  { id: 'jw-math-6', exam: 'JEE', subject: 'Mathematics', chapterName: 'Differential Equations', classLevel: 'Class 12', avgQuestions: 1.7, weightagePct: 5.7, expectedMarks: 7, effort: 'Low', yieldTier: 'high-yield', strategyNote: 'Linear DE (Integrating Factor) appears in almost every shift.' },
  { id: 'jw-math-7', exam: 'JEE', subject: 'Mathematics', chapterName: 'Statistics & Probability', classLevel: 'Class 12', avgQuestions: 2.2, weightagePct: 7.3, expectedMarks: 9, effort: 'Low', yieldTier: 'high-yield', strategyNote: 'Variance/mean formula + Bayes theorem = guaranteed 8 marks.' },
  { id: 'jw-math-8', exam: 'JEE', subject: 'Mathematics', chapterName: 'Straight Lines & Circles', classLevel: 'Class 11', avgQuestions: 2.0, weightagePct: 6.7, expectedMarks: 8, effort: 'Medium', yieldTier: 'moderate', strategyNote: 'Moderate length; focus on chord, tangent & family of circles.' },
  { id: 'jw-math-9', exam: 'JEE', subject: 'Mathematics', chapterName: 'Complex Numbers', classLevel: 'Class 11', avgQuestions: 1.2, weightagePct: 4.0, expectedMarks: 5, effort: 'High', yieldTier: 'moderate', strategyNote: 'Rotation & locus problems can be tricky; prioritize modulus/argument basics.' },
  { id: 'jw-math-10', exam: 'JEE', subject: 'Mathematics', chapterName: 'Indefinite Integration', classLevel: 'Class 12', avgQuestions: 0.6, weightagePct: 2.0, expectedMarks: 2, effort: 'High', yieldTier: 'skippable', strategyNote: 'Huge trick space with minimal standalone weightage — learn standard forms for Definite only.' },
  { id: 'jw-math-11', exam: 'JEE', subject: 'Mathematics', chapterName: 'Trigonometric Equations & Properties', classLevel: 'Class 11', avgQuestions: 0.7, weightagePct: 2.3, expectedMarks: 3, effort: 'High', yieldTier: 'skippable', strategyNote: 'Low direct weightage; only retain core identities used inside Calculus.' },

  // ===================== NEET BIOLOGY =====================
  { id: 'nw-bio-1', exam: 'NEET', subject: 'Biology', chapterName: 'Molecular Basis of Inheritance & Principles of Inheritance', classLevel: 'Class 12', avgQuestions: 11.5, weightagePct: 12.8, expectedMarks: 46, effort: 'Medium', yieldTier: 'high-yield', strategyNote: 'Biggest single score driver in NEET Biology — master every NCERT line & pedigree chart.' },
  { id: 'nw-bio-2', exam: 'NEET', subject: 'Biology', chapterName: 'Biotechnology: Principles, Processes & Applications', classLevel: 'Class 12', avgQuestions: 8.5, weightagePct: 9.4, expectedMarks: 34, effort: 'Low', yieldTier: 'high-yield', strategyNote: 'Just 2 short NCERT chapters giving 32–36 marks every year! Ultimate Must-Do.' },
  { id: 'nw-bio-3', exam: 'NEET', subject: 'Biology', chapterName: 'Cell: The Unit of Life, Biomolecules & Cell Cycle', classLevel: 'Class 11', avgQuestions: 9.0, weightagePct: 10.0, expectedMarks: 36, effort: 'Low', yieldTier: 'high-yield', strategyNote: 'Meiosis stages, organelles & enzyme graphs appear directly from NCERT.' },
  { id: 'nw-bio-4', exam: 'NEET', subject: 'Biology', chapterName: 'Human Reproduction & Reproductive Health', classLevel: 'Class 12', avgQuestions: 6.5, weightagePct: 7.2, expectedMarks: 26, effort: 'Low', yieldTier: 'high-yield', strategyNote: 'Hormonal cycle, gametogenesis & contraceptive tables are guaranteed marks.' },
  { id: 'nw-bio-5', exam: 'NEET', subject: 'Biology', chapterName: 'Plant Physiology (Photosynthesis, Respiration & PGR)', classLevel: 'Class 11', avgQuestions: 7.0, weightagePct: 7.8, expectedMarks: 28, effort: 'Medium', yieldTier: 'high-yield', strategyNote: 'C3/C4 pathways, ETS & phytohormones yield consistent assertion-reason questions.' },
  { id: 'nw-bio-6', exam: 'NEET', subject: 'Biology', chapterName: 'Ecology & Environment (3 Chapters)', classLevel: 'Class 12', avgQuestions: 7.5, weightagePct: 8.3, expectedMarks: 30, effort: 'Low', yieldTier: 'high-yield', strategyNote: 'Fastest 30 marks in NEET — memorize population curves & biodiversity hotspots.' },
  { id: 'nw-bio-7', exam: 'NEET', subject: 'Biology', chapterName: 'Animal Kingdom & Biological Classification', classLevel: 'Class 11', avgQuestions: 6.0, weightagePct: 6.7, expectedMarks: 24, effort: 'Medium', yieldTier: 'moderate', strategyNote: 'Example-heavy; revise phylum summary tables weekly.' },
  { id: 'nw-bio-8', exam: 'NEET', subject: 'Biology', chapterName: 'Anatomy & Morphology of Flowering Plants', classLevel: 'Class 11', avgQuestions: 4.5, weightagePct: 5.0, expectedMarks: 18, effort: 'High', yieldTier: 'moderate', strategyNote: 'Focus strictly on NCERT families (Fabaceae/Solanaceae/Liliaceae) & vascular bundles.' },
  { id: 'nw-bio-9', exam: 'NEET', subject: 'Biology', chapterName: 'Living World & Taxonomic Aids', classLevel: 'Class 11', avgQuestions: 0.8, weightagePct: 0.9, expectedMarks: 3, effort: 'Low', yieldTier: 'skippable', strategyNote: 'Very low weightage after syllabus rationalization — 15-minute read only.' },

  // ===================== NEET PHYSICS =====================
  { id: 'nw-phy-1', exam: 'NEET', subject: 'Physics', chapterName: 'Modern Physics & Semiconductors', classLevel: 'Class 12', avgQuestions: 7.2, weightagePct: 16.0, expectedMarks: 29, effort: 'Low', yieldTier: 'high-yield', strategyNote: 'Highest-scoring NEET Physics block — direct 1-step formulas & logic gates.' },
  { id: 'nw-phy-2', exam: 'NEET', subject: 'Physics', chapterName: 'Current Electricity & Electrostatics', classLevel: 'Class 12', avgQuestions: 6.5, weightagePct: 14.4, expectedMarks: 26, effort: 'Medium', yieldTier: 'high-yield', strategyNote: 'Guaranteed 6–7 numericals on resistors, circuits & capacitors.' },
  { id: 'nw-phy-3', exam: 'NEET', subject: 'Physics', chapterName: 'Optics (Ray & Wave)', classLevel: 'Class 12', avgQuestions: 4.8, weightagePct: 10.7, expectedMarks: 19, effort: 'Medium', yieldTier: 'high-yield', strategyNote: 'YDSE, lenses & optical instruments are standard NEET favorites.' },
  { id: 'nw-phy-4', exam: 'NEET', subject: 'Physics', chapterName: 'Thermodynamics & KTG', classLevel: 'Class 11', avgQuestions: 3.8, weightagePct: 8.4, expectedMarks: 15, effort: 'Low', yieldTier: 'high-yield', strategyNote: 'Carnot engine, Cp/Cv & rms speed yield easy 15+ marks.' },
  { id: 'nw-phy-5', exam: 'NEET', subject: 'Physics', chapterName: 'Rotational Motion', classLevel: 'Class 11', avgQuestions: 2.2, weightagePct: 4.9, expectedMarks: 9, effort: 'High', yieldTier: 'skippable', strategyNote: 'Time-intensive for NEET students — only memorize Moment of Inertia & rolling formulas.' },
  { id: 'nw-phy-6', exam: 'NEET', subject: 'Physics', chapterName: 'Mechanical Properties of Solids & Fluids', classLevel: 'Class 11', avgQuestions: 1.8, weightagePct: 4.0, expectedMarks: 7, effort: 'High', yieldTier: 'skippable', strategyNote: 'Low return vs effort — learn Young modulus & terminal velocity formulas only.' },

  // ===================== NEET CHEMISTRY =====================
  { id: 'nw-chem-1', exam: 'NEET', subject: 'Chemistry', chapterName: 'Chemical Bonding & Coordination Compounds', classLevel: 'Class 12', avgQuestions: 6.5, weightagePct: 14.4, expectedMarks: 26, effort: 'Low', yieldTier: 'high-yield', strategyNote: 'Hybridization, VSEPR, MOT & CFT give 24+ direct NCERT marks.' },
  { id: 'nw-chem-2', exam: 'NEET', subject: 'Chemistry', chapterName: 'GOC, Hydrocarbons & Carbonyl Compounds', classLevel: 'Class 12', avgQuestions: 7.0, weightagePct: 15.6, expectedMarks: 28, effort: 'Medium', yieldTier: 'high-yield', strategyNote: 'NCERT reagent conversions & stability order dominate Organic section.' },
  { id: 'nw-chem-3', exam: 'NEET', subject: 'Chemistry', chapterName: 'Equilibrium & Thermodynamics', classLevel: 'Class 11', avgQuestions: 4.8, weightagePct: 10.7, expectedMarks: 19, effort: 'Medium', yieldTier: 'moderate', strategyNote: 'Focus on Ksp, Le Chatelier & Gibbs free energy formulas.' },
  { id: 'nw-chem-4', exam: 'NEET', subject: 'Chemistry', chapterName: 'Electrochemistry & Chemical Kinetics', classLevel: 'Class 12', avgQuestions: 4.2, weightagePct: 9.3, expectedMarks: 17, effort: 'Low', yieldTier: 'high-yield', strategyNote: 'Standard Nernst, Faraday & first-order numericals.' },
  { id: 'nw-chem-5', exam: 'NEET', subject: 'Chemistry', chapterName: 'Salt Analysis & Practical Chemistry', classLevel: 'Class 12', avgQuestions: 1.0, weightagePct: 2.2, expectedMarks: 4, effort: 'High', yieldTier: 'skippable', strategyNote: 'Skippable unless targeting 680+; revise only flame test & key group reagents.' },
];
