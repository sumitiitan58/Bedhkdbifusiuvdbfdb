export interface FlagshipChapterBridge {
  id: string;
  slug: string;
  title: string;
  subject: 'Physics' | 'Chemistry' | 'Mathematics' | 'Biology';
  bsebCode?: string;
  pyqCount2019_2026: number;
  weightagePercent: number;
  boardCoreSummary: string[];
  competencyExemplar: string[];
  jeeNeetPyqHighlights: string[];
  flashcards: Array<{ front: string; back: string }>;
}

export interface BsebSubjectHubItem {
  code: string;
  name: string;
  classLevel: 'Class 10' | 'Class 12';
  totalObjective: 70 | 100;
  maxEvaluated: 35 | 50;
  shortQuestions: string;
  longQuestions: string;
  highYieldTopics: string[];
}

export const BSEB_SUBJECT_CODE_HUB: BsebSubjectHubItem[] = [
  {
    code: '110',
    name: 'Mathematics (गणित)',
    classLevel: 'Class 12',
    totalObjective: 100,
    maxEvaluated: 50,
    shortQuestions: '30 Qs (Answer any 15 × 2M = 30M)',
    longQuestions: '8 Qs (Answer any 4 × 5M = 20M)',
    highYieldTopics: ['Matrices & Determinants', 'Differentiation & Integration', 'Vectors & 3D Geometry', 'Linear Programming (5M)'],
  },
  {
    code: '112',
    name: 'Science (विज्ञान)',
    classLevel: 'Class 10',
    totalObjective: 100,
    maxEvaluated: 50,
    shortQuestions: '24 Qs across Phy/Chem/Bio (Answer 12 × 2M)',
    longQuestions: '6 Qs across Phy/Chem/Bio (Answer 3 × 5M/6M)',
    highYieldTopics: ['Light Reflection & Refraction', 'Electricity & Ohm Law', 'Carbon Compounds', 'Life Processes & Heredity'],
  },
  {
    code: '117',
    name: 'Physics (भौतिकी)',
    classLevel: 'Class 12',
    totalObjective: 70,
    maxEvaluated: 35,
    shortQuestions: '20 Qs (Answer any 10 × 2M = 20M)',
    longQuestions: '6 Qs (Answer any 3 × 5M = 15M)',
    highYieldTopics: ['Electrostatics & Gauss Law', 'Current Electricity & Kirchhoff', 'Ray & Wave Optics', 'Modern Physics & Logic Gates'],
  },
  {
    code: '119',
    name: 'Biology (जीव विज्ञान)',
    classLevel: 'Class 12',
    totalObjective: 70,
    maxEvaluated: 35,
    shortQuestions: '20 Qs (Answer any 10 × 2M = 20M)',
    longQuestions: '6 Qs (Answer any 3 × 5M = 15M)',
    highYieldTopics: ['Molecular Basis of Inheritance', 'Biotechnology & PCR', 'Human Reproduction', 'Ecosystem & Biodiversity'],
  },
];

export const TOP_15_FLAGSHIP_CHAPTERS: FlagshipChapterBridge[] = [
  {
    id: 'flag-modern-physics',
    slug: 'modern-physics',
    title: 'Modern Physics',
    subject: 'Physics',
    bsebCode: '117',
    pyqCount2019_2026: 96,
    weightagePercent: 9.8,
    boardCoreSummary: [
      'Einstein Photoelectric Equation: K_max = hν - φ₀ = eV₀',
      'de Broglie Wavelength: λ = h/p = 12.27 / √V Å (for electrons)',
      'Bohr Radius r_n = 0.529 n²/Z Å and Energy E_n = -13.6 Z²/n² eV',
    ],
    competencyExemplar: [
      'Case Study: Stopping potential vs frequency graph slope is always h/e regardless of metal surface.',
      'CBSE Assertion-Reason: Nuclear density is independent of mass number A (~2.3 × 10¹⁷ kg/m³).',
    ],
    jeeNeetPyqHighlights: [
      'JEE Main 2025: Ratio of shortest wavelength in Lyman to Balmer series = 1 : 4.',
      'NEET 2024: Binding energy per nucleon peaks near Fe-56 (8.8 MeV).',
    ],
    flashcards: [
      { front: 'de Broglie wavelength for electron accelerated through V volts', back: 'λ = 12.27 / √V Å' },
      { front: 'Radioactive half-life vs decay constant', back: 'T₁/₂ = ln(2)/λ = 0.693 / λ' },
    ],
  },
  {
    id: 'flag-electrostatics',
    slug: 'electrostatics',
    title: 'Electrostatics',
    subject: 'Physics',
    bsebCode: '117',
    pyqCount2019_2026: 88,
    weightagePercent: 8.6,
    boardCoreSummary: [
      'Gauss Law: ∮ E·dA = q_enclosed / ε₀ (BSEB 5M derivation favorite)',
      'Electric dipole axial field = 2kp/r³, equatorial field = kp/r³',
      'Parallel plate capacitor C = Kε₀A/d, energy density u = ½ε₀E²',
    ],
    competencyExemplar: [
      'NCERT Exemplar: Inside a charged spherical shell, E = 0 while potential V = kQ/R is constant.',
      'CBSE Competency: Inserting a dielectric slab with battery disconnected reduces E and V by factor K.',
    ],
    jeeNeetPyqHighlights: [
      'JEE Main 2026: Charge at corner of cube contributes q / (8ε₀) total flux, q / (24ε₀) per far face.',
      'NEET 2025: Work done rotating dipole from θ₁ to θ₂ is pE(cos θ₁ - cos θ₂).',
    ],
    flashcards: [
      { front: 'Electric field just outside a charged conductor', back: 'E = σ / ε₀ (perpendicular to surface)' },
      { front: 'Torque on electric dipole in uniform E', back: 'τ = p × E = pE sin θ' },
    ],
  },
  {
    id: 'flag-current-electricity',
    slug: 'current-electricity',
    title: 'Current Electricity',
    subject: 'Physics',
    bsebCode: '117',
    pyqCount2019_2026: 92,
    weightagePercent: 9.1,
    boardCoreSummary: [
      'Drift velocity v_d = (eE/m)τ and current I = n e A v_d',
      'Kirchhoff Junction Law (Charge conservation) & Loop Law (Energy conservation)',
      'Balanced Wheatstone bridge: P/Q = R/S (zero galvanometer deflection)',
    ],
    competencyExemplar: [
      'CBSE Case Study: Stretching a wire to n times length increases resistance by n² (R′ = n²R).',
      'BSEB 2M: Temperature coefficient α is positive for metals and negative for semiconductors.',
    ],
    jeeNeetPyqHighlights: [
      'JEE Main 2025: Maximum power transfer occurs when external load R = internal resistance r.',
      'NEET 2026: Meter bridge null point shifts when unknown resistance is heated.',
    ],
    flashcards: [
      { front: 'Wire stretched to n times its original length — new resistance?', back: 'R_new = n² R (since volume remains constant)' },
      { front: 'Cells in parallel equivalent EMF (2 cells)', back: 'E_eq = (E₁r₂ + E₂r₁) / (r₁ + r₂)' },
    ],
  },
  {
    id: 'flag-ray-optics',
    slug: 'ray-optics',
    title: 'Ray Optics & Optical Instruments',
    subject: 'Physics',
    bsebCode: '117',
    pyqCount2019_2026: 84,
    weightagePercent: 8.2,
    boardCoreSummary: [
      'Lens Maker Formula: 1/f = (μ - 1)(1/R₁ - 1/R₂) — Top BSEB 5M derivation!',
      'Total Internal Reflection requires denser → rarer medium and i > i_c (sin i_c = 1/μ)',
      'Compound microscope magnification M = (L/f_o)(1 + D/f_e)',
    ],
    competencyExemplar: [
      'CBSE 50% Competency: Immersing a convex glass lens (μ=1.5) in CS₂ (μ=1.63) makes it diverge!',
      'Prism minimum deviation: μ = sin((A+δ_m)/2) / sin(A/2).',
    ],
    jeeNeetPyqHighlights: [
      'JEE Main 2025: Silvered plano-convex lens effective focal length 1/F = 2/f_lens + 1/f_mirror.',
      'NEET 2024: Astronomical telescope tube length in normal adjustment L = f_o + f_e.',
    ],
    flashcards: [
      { front: 'Power of lens combination in contact', back: 'P = P₁ + P₂ (in Dioptres, f in metres)' },
      { front: 'Critical angle formula', back: 'sin(i_c) = n_rarer / n_denser' },
    ],
  },
  {
    id: 'flag-semiconductors',
    slug: 'semiconductors',
    title: 'Semiconductors & Logic Gates',
    subject: 'Physics',
    bsebCode: '117',
    pyqCount2019_2026: 74,
    weightagePercent: 7.4,
    boardCoreSummary: [
      'Mass action law: n_e · n_h = n_i² (p-type: holes majority, n-type: electrons majority)',
      'Full-wave rectifier output ripple frequency = 2 × input AC frequency',
      'Universal Logic Gates: NAND & NOR (guaranteed 2–3 OMR Qs in BSEB 117!)',
    ],
    competencyExemplar: [
      'CBSE Competency: Zener diode operates in reverse breakdown region as a voltage regulator.',
      'De Morgan Laws: (A+B)′ = A′·B′ and (A·B)′ = A′+B′.',
    ],
    jeeNeetPyqHighlights: [
      'JEE Main 2026: Identify truth table of combined NAND-NOT circuit (100% scoring question).',
      'NEET 2025: Forward bias decreases depletion layer width and barrier potential.',
    ],
    flashcards: [
      { front: 'Which gates are Universal Logic Gates?', back: 'NAND and NOR gates' },
      { front: 'De Morgan Theorem 1', back: 'NOT(A OR B) = (NOT A) AND (NOT B)' },
    ],
  },
  {
    id: 'flag-coordination',
    slug: 'coordination-compounds',
    title: 'Coordination Compounds',
    subject: 'Chemistry',
    pyqCount2019_2026: 89,
    weightagePercent: 8.8,
    boardCoreSummary: [
      'Werner Theory: Primary valency = oxidation state; Secondary valency = coordination number',
      'Spectrochemical Series: I⁻ < Br⁻ < Cl⁻ < F⁻ < OH⁻ < H₂O < NH₃ < en < CN⁻ < CO',
      'Magnetic moment spin-only: μ = √(n(n+2)) BM',
    ],
    competencyExemplar: [
      'NCERT Exemplar: [Ni(CN)₄]²⁻ is square planar (dsp², diamagnetic), [NiCl₄]²⁻ is tetrahedral (sp³, 2 unpaired e⁻).',
      'CFSE for octahedral d⁶ strong field = -2.4 Δ_o + 2P.',
    ],
    jeeNeetPyqHighlights: [
      'JEE Main 2025: Optical isomerism shown by cis-[Co(en)₂Cl₂]⁺ (trans is optically inactive).',
      'NEET 2025: Linkage isomerism occurs with ambidentate ligands like NO₂⁻ / ONO⁻ and SCN⁻ / NCS⁻.',
    ],
    flashcards: [
      { front: 'Spin-only magnetic moment formula', back: 'μ = √(n(n + 2)) Bohr Magnetons' },
      { front: 'Relationship between Δ_t and Δ_o', back: 'Δ_t = (4/9) Δ_o' },
    ],
  },
  {
    id: 'flag-goc',
    slug: 'general-organic-chemistry',
    title: 'General Organic Chemistry (GOC)',
    subject: 'Chemistry',
    pyqCount2019_2026: 94,
    weightagePercent: 9.4,
    boardCoreSummary: [
      'Electronic Effects priority: Resonance (+M/-M) > Hyperconjugation > Inductive (+I/-I)',
      'Huckel Aromaticity: Cyclic, planar, fully conjugated, (4n + 2) π electrons',
      'Acidic strength ∝ stability of conjugate base (electron-withdrawing groups increase acidity)',
    ],
    competencyExemplar: [
      'CBSE Competency: Ortho-nitrophenol has lower boiling point than para-nitrophenol (intramolecular H-bonding).',
      'Basicity in aqueous medium: (CH₃)₂NH > CH₃NH₂ > (CH₃)₃N > NH₃.',
    ],
    jeeNeetPyqHighlights: [
      'JEE Main 2026: Number of hyperconjugating structures equals α-H count on sp³ carbons.',
      'NEET 2025: Cyclopentadienyl anion (6π e⁻) is aromatic and unusually stable.',
    ],
    flashcards: [
      { front: 'Huckel rule for aromaticity', back: 'Planar, cyclic, conjugated with (4n + 2) π electrons' },
      { front: 'Stability order of carbocations', back: '3° > 2° > 1° > CH₃⁺ (Resonance > Hyperconjugation > +I)' },
    ],
  },
  {
    id: 'flag-thermodynamics',
    slug: 'thermodynamics',
    title: 'Chemical Thermodynamics',
    subject: 'Chemistry',
    pyqCount2019_2026: 78,
    weightagePercent: 7.7,
    boardCoreSummary: [
      'First Law: ΔU = q + w (IUPAC sign convention: work done ON system is positive)',
      'Enthalpy relation: ΔH = ΔU + Δn_g RT',
      'Gibbs Energy: ΔG = ΔH - TΔS; ΔG° = -RT ln K_eq',
    ],
    competencyExemplar: [
      'CBSE Competency: Reversible isothermal expansion work w = -2.303 nRT log(V₂/V₁).',
      'Extensive vs Intensive: Volume/Enthalpy are extensive; Temperature/Density/Molar enthalpy are intensive.',
    ],
    jeeNeetPyqHighlights: [
      'JEE Main 2025: For free expansion of ideal gas in vacuum, w = 0, q = 0, ΔU = 0.',
      'NEET 2024: Spontaneity at all temperatures when ΔH < 0 and ΔS > 0.',
    ],
    flashcards: [
      { front: 'Relation between ΔH and ΔU for gas reactions', back: 'ΔH = ΔU + Δn_g RT' },
      { front: 'Standard Gibbs energy & equilibrium constant', back: 'ΔG° = -2.303 RT log₁₀(K)' },
    ],
  },
  {
    id: 'flag-chemical-bonding',
    slug: 'chemical-bonding',
    title: 'Chemical Bonding & MOT',
    subject: 'Chemistry',
    pyqCount2019_2026: 86,
    weightagePercent: 8.5,
    boardCoreSummary: [
      'VSEPR Shapes: sp (Linear), sp² (Trigonal planar), sp³ (Tetrahedral), sp³d (TBP), sp³d² (Octahedral)',
      'MOT Bond Order = ½(N_b - N_a); O₂ (BO=2, paramagnetic with 2 unpaired e⁻)',
      'Fajan Rules: Small cation + large anion = higher covalent character',
    ],
    competencyExemplar: [
      'NCERT Exemplar: Dipole moment of NH₃ (1.47 D) > NF₃ (0.23 D) due to orbital dipole direction.',
      'B₂ and O₂ are paramagnetic under Molecular Orbital Theory.',
    ],
    jeeNeetPyqHighlights: [
      'JEE Main 2026: Isoelectronic species N₂, CO, CN⁻, NO⁺ all have Bond Order = 3.0.',
      'NEET 2025: ClF₃ has T-shape (sp³d, 3 bond pairs + 2 lone pairs).',
    ],
    flashcards: [
      { front: 'Bond order of O₂, O₂⁺, O₂⁻, O₂²⁻', back: '2.0, 2.5, 1.5, 1.0 respectively' },
      { front: 'Shape of XeF₄', back: 'Square Planar (sp³d², 4 BP + 2 LP)' },
    ],
  },
  {
    id: 'flag-aldehydes-ketones',
    slug: 'aldehydes-ketones',
    title: 'Aldehydes, Ketones & Carboxylic Acids',
    subject: 'Chemistry',
    pyqCount2019_2026: 82,
    weightagePercent: 8.1,
    boardCoreSummary: [
      'Aldol Condensation: Needs α-H with dilute NaOH → β-hydroxy aldehyde → α,β-unsaturated carbonyl',
      'Cannizzaro Reaction: No α-H (HCHO, PhCHO) with conc. NaOH → alcohol + carboxylate salt',
      'Distinction tests: Tollens (silver mirror) & Fehling (red ppt) positive for aliphatic aldehydes',
    ],
    competencyExemplar: [
      'CBSE 5M Naming Conversions: Rosenmund (Pd/BaSO₄), Stephen (SnCl₂/HCl), Clemmensen (Zn-Hg/HCl), Wolff-Kishner.',
      'Iodoform Test (I₂ + NaOH) positive for CH₃CO- and CH₃CH(OH)- groups.',
    ],
    jeeNeetPyqHighlights: [
      'JEE Main 2025: Reactivity toward nucleophilic addition: HCHO > CH₃CHO > CH₃COCH₃.',
      'NEET 2026: HVZ reaction halogenates α-carbon of carboxylic acids using X₂ / Red P.',
    ],
    flashcards: [
      { front: 'Reagent for Clemmensen vs Wolff-Kishner reduction', back: 'Clemmensen: Zn-Hg/conc. HCl (acidic); Wolff-Kishner: NH₂NH₂/KOH (basic)' },
      { front: 'Condition for Cannizzaro reaction', back: 'Aldehydes lacking α-hydrogen + conc. alkali' },
    ],
  },
  {
    id: 'flag-matrices',
    slug: 'matrices-determinants',
    title: 'Matrices & Determinants',
    subject: 'Mathematics',
    bsebCode: '110',
    pyqCount2019_2026: 90,
    weightagePercent: 8.9,
    boardCoreSummary: [
      'Inverse: A⁻¹ = adj(A) / |A| (exists iff |A| ≠ 0, non-singular)',
      'Key identities: |kA| = kⁿ|A|, |adj(A)| = |A|ⁿ⁻¹, adj(AB) = adj(B)adj(A)',
      'Symmetric (Aᵀ = A) & Skew-symmetric (Aᵀ = -A, diagonal elements 0)',
    ],
    competencyExemplar: [
      'BSEB 110 5M Guaranteed: Solve 3-variable linear system AX = B using matrix inversion.',
      'CBSE Competency: Cayley-Hamilton theorem — every square matrix satisfies its characteristic equation.',
    ],
    jeeNeetPyqHighlights: [
      'JEE Main 2026: Cramer’s Rule consistency checks (Δ = 0, Δ₁ = Δ₂ = Δ₃ = 0 → infinite/no solutions).',
      'JEE Main 2025: |adj(adj(A))| = |A|^(n-1)².',
    ],
    flashcards: [
      { front: 'Determinant of adj(A) for n×n matrix', back: '|adj(A)| = |A|^(n - 1)' },
      { front: 'Determinant of skew-symmetric matrix of odd order', back: 'Always 0' },
    ],
  },
  {
    id: 'flag-3d-geometry',
    slug: '3d-geometry',
    title: '3D Geometry',
    subject: 'Mathematics',
    bsebCode: '110',
    pyqCount2019_2026: 95,
    weightagePercent: 9.5,
    boardCoreSummary: [
      'Direction cosines: l² + m² + n² = 1',
      'Shortest distance between skew lines: d = |(a₂ - a₁)·(b₁ × b₂)| / |b₁ × b₂|',
      'Angle between lines: cos θ = |b₁·b₂| / (|b₁||b₂|)',
    ],
    competencyExemplar: [
      'BSEB 110 & CBSE 5M Favorite: Shortest distance between two skew lines in vector & Cartesian form.',
      'Foot of perpendicular from point P to line r = a + λb via dot product = 0.',
    ],
    jeeNeetPyqHighlights: [
      'JEE Main 2026: Image of a point in a line/plane (highest-frequency Maths question!).',
      'JEE Main 2025: Coplanarity condition [a₂ - a₁  b₁  b₂] = 0.',
    ],
    flashcards: [
      { front: 'Shortest distance between parallel lines r=a₁+λb and r=a₂+μb', back: 'd = |(a₂ - a₁) × b| / |b|' },
      { front: 'Sum of squares of direction cosines', back: 'cos²α + cos²β + cos²γ = l² + m² + n² = 1' },
    ],
  },
  {
    id: 'flag-vectors',
    slug: 'vectors',
    title: 'Vector Algebra',
    subject: 'Mathematics',
    bsebCode: '110',
    pyqCount2019_2026: 76,
    weightagePercent: 7.5,
    boardCoreSummary: [
      'Dot product a·b = |a||b|cos θ (Projection of a on b = a·b̂)',
      'Cross product |a × b| = |a||b|sin θ (Area of triangle = ½|a × b|)',
      'Lagrange Identity: |a × b|² + (a·b)² = |a|²|b|²',
    ],
    competencyExemplar: [
      'BSEB 110 OMR Favorite: i·i = 1, i·j = 0, i × j = k, j × i = -k.',
      'Scalar triple product [a b c] = a·(b × c) gives volume of parallelepiped.',
    ],
    jeeNeetPyqHighlights: [
      'JEE Main 2025: Vector triple product a × (b × c) = (a·c)b - (a·b)c.',
      'JEE Main 2026: Unit vector perpendicular to both a and b is ±(a × b)/|a × b|.',
    ],
    flashcards: [
      { front: 'Projection of vector a along vector b', back: '(a · b) / |b|' },
      { front: 'Vector triple product expansion', back: 'a × (b × c) = (a·c)b - (a·b)c' },
    ],
  },
  {
    id: 'flag-genetics-biotech',
    slug: 'genetics-biotechnology',
    title: 'Genetics & Biotechnology',
    subject: 'Biology',
    bsebCode: '119',
    pyqCount2019_2026: 112,
    weightagePercent: 14.5,
    boardCoreSummary: [
      'Central Dogma: DNA → (Transcription) → mRNA → (Translation) → Protein',
      'Lac Operon: Inducible operon (Lactose binds repressor, turns structural genes z, y, a ON)',
      'PCR Steps: Denaturation (94°C) → Annealing (54°C) → Extension (72°C, Taq polymerase)',
    ],
    competencyExemplar: [
      'NCERT Exemplar: EcoRI recognizes palindromic sequence 5′-GAATTC-3′ and cuts between G and A.',
      'BSEB 119 5M: Semi-conservative DNA replication (Meselson & Stahl N¹⁵/N¹⁴ experiment).',
    ],
    jeeNeetPyqHighlights: [
      'NEET 2026: pBR322 cloning vector selectable markers are ampᴿ and tetᴿ.',
      'NEET 2025: Gel electrophoresis separates negatively charged DNA fragments toward anode.',
    ],
    flashcards: [
      { front: 'Start codon & 3 Stop codons in Genetic Code', back: 'Start: AUG (Met) | Stop: UAA, UAG, UGA' },
      { front: 'Thermostable enzyme used in PCR', back: 'Taq DNA polymerase (from Thermus aquaticus)' },
    ],
  },
  {
    id: 'flag-human-physiology',
    slug: 'human-physiology',
    title: 'Human Physiology',
    subject: 'Biology',
    bsebCode: '119',
    pyqCount2019_2026: 108,
    weightagePercent: 13.8,
    boardCoreSummary: [
      'Cardiac Cycle: 0.8s (Stroke volume ~70 mL × 72 bpm = 5 L/min cardiac output)',
      'ECG Waves: P (atrial depolarisation), QRS (ventricular depolarisation), T (ventricular repolarisation)',
      'Nephron Counter-Current: Loop of Henle & vasa recta concentrate urine up to 1200 mOsmol/L',
    ],
    competencyExemplar: [
      'NCERT Line: Oxygen-haemoglobin dissociation curve shifts RIGHT on high pCO₂, high H⁺, high Temp (Bohr effect).',
      'Sliding Filament Theory: Ca²⁺ binds troponin, exposing myosin binding sites on actin.',
    ],
    jeeNeetPyqHighlights: [
      'NEET 2025: Vital Capacity (VC) = ERV + TV + IRV.',
      'NEET 2026: ADH (Vasopressin) increases water reabsorption in DCT & collecting duct.',
    ],
    flashcards: [
      { front: 'Normal Glomerular Filtration Rate (GFR)', back: '125 mL/min or ~180 Litres/day' },
      { front: 'Hormones of anterior pituitary', back: 'GH, PRL, TSH, ACTH, LH, FSH' },
    ],
  },
];

export interface BsebOmrQuestion {
  qNo: number;
  subject: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  difficulty: 'Easy' | 'Medium' | 'Trap';
}

const BSEB_SEED_STEMS: Array<{
  subject: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  difficulty: 'Easy' | 'Medium' | 'Trap';
}> = [
  {
    subject: 'Physics (117)',
    question: 'SI unit of Electric Dipole Moment (विद्युत द्विध्रुव आघूर्ण) is:',
    options: ['C·m', 'C/m', 'N/C', 'V/m'],
    correctIndex: 0,
    difficulty: 'Easy',
  },
  {
    subject: 'Physics (117)',
    question: 'Value of 1 / (4πε₀) in SI units is:',
    options: ['9 × 10⁹ N·m²/C²', '8.85 × 10⁻¹²', '9 × 10⁻⁹', '1.6 × 10⁻¹⁹'],
    correctIndex: 0,
    difficulty: 'Easy',
  },
  {
    subject: 'Physics (117)',
    question: 'Kirchhoff’s Second Law (Loop Rule) is based on conservation of:',
    options: ['Charge', 'Energy', 'Momentum', 'Angular Momentum'],
    correctIndex: 1,
    difficulty: 'Easy',
  },
  {
    subject: 'Physics (117)',
    question: 'Power factor of a pure inductive AC circuit is:',
    options: ['1', '0', '0.5', '∞'],
    correctIndex: 1,
    difficulty: 'Medium',
  },
  {
    subject: 'Physics (117)',
    question: 'Boolean expression for NAND gate is:',
    options: ['Y = A + B', 'Y = A · B', 'Y = (A · B)′', 'Y = (A + B)′'],
    correctIndex: 2,
    difficulty: 'Easy',
  },
  {
    subject: 'Physics (117)',
    question: 'Power of a convex lens of focal length 20 cm is:',
    options: ['+5 D', '-5 D', '+2 D', '+0.2 D'],
    correctIndex: 0,
    difficulty: 'Easy',
  },
  {
    subject: 'Physics (117)',
    question: 'If a wire is stretched to double its length, its resistance becomes:',
    options: ['2 times', '4 times', 'Half', 'Same'],
    correctIndex: 1,
    difficulty: 'Trap',
  },
  {
    subject: 'Maths (110)',
    question: 'Derivative d/dx (tan⁻¹ x) equals:',
    options: ['1 / (1 + x²)', '1 / √(1 - x²)', 'sec² x', '-1 / (1 + x²)'],
    correctIndex: 0,
    difficulty: 'Easy',
  },
  {
    subject: 'Maths (110)',
    question: 'Value of ∫₀^(π/2) sin x dx is:',
    options: ['0', '1', '2', 'π/2'],
    correctIndex: 1,
    difficulty: 'Easy',
  },
  {
    subject: 'Maths (110)',
    question: 'For a 3×3 matrix A, |2A| equals:',
    options: ['2|A|', '4|A|', '8|A|', '6|A|'],
    correctIndex: 2,
    difficulty: 'Trap',
  },
  {
    subject: 'Biology (119)',
    question: 'Which enzyme joins Okazaki fragments during DNA replication?',
    options: ['Helicase', 'DNA Ligase', 'Primase', 'Polymerase I'],
    correctIndex: 1,
    difficulty: 'Easy',
  },
  {
    subject: 'Chemistry (118)',
    question: 'Tollens reagent gives silver mirror with:',
    options: ['Aldehydes', 'Ketones', 'Alkanes', 'Ethers'],
    correctIndex: 0,
    difficulty: 'Easy',
  },
  {
    subject: 'Science (112)',
    question: 'Commercial unit 1 kWh is equal to:',
    options: ['3.6 × 10⁶ J', '3.6 × 10³ J', '1000 J', '746 J'],
    correctIndex: 0,
    difficulty: 'Easy',
  },
  {
    subject: 'Physics (117)',
    question: 'Which electromagnetic wave has the shortest wavelength?',
    options: ['Radio waves', 'Infrared', 'X-rays', 'Gamma rays'],
    correctIndex: 3,
    difficulty: 'Medium',
  },
];

export function generateBsebOmrPaper(totalQuestions: 70 | 100): BsebOmrQuestion[] {
  const list: BsebOmrQuestion[] = [];
  for (let i = 0; i < totalQuestions; i++) {
    const seed = BSEB_SEED_STEMS[i % BSEB_SEED_STEMS.length];
    const variantNum = Math.floor(i / BSEB_SEED_STEMS.length) + 1;
    list.push({
      qNo: i + 1,
      subject: seed.subject,
      question:
        variantNum === 1
          ? seed.question
          : `[Set ${variantNum}] ${seed.question}`,
      options: seed.options,
      correctIndex: seed.correctIndex,
      difficulty: seed.difficulty,
    });
  }
  return list;
}
