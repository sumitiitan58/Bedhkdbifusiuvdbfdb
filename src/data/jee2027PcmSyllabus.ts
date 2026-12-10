import type { ChapterDifficulty, ChapterRecord, StudyMaterialRecord } from '../types';

export type Jee2027SubjectId = 'subj-physics' | 'subj-chemistry' | 'subj-mathematics';
export type Jee2027ClassLabel = '11th' | '12th' | '11th & 12th';
export type Jee2027ExamScope = 'Main + Adv' | 'Adv Only' | 'Foundation + Adv';
export type JeeMaterialPolicyCategory =
  | 'Notes'
  | 'Formula Sheets'
  | 'Mindmaps'
  | 'PYQs'
  | 'DPPs';

export const JEE_2027_SYLLABUS_PDF_URL =
  '/assets/aistudio/JEE_2027_Complete_PCM_Master_Syllabus_2_d2074a0e.pdf';

export interface Jee2027SyllabusEntry {
  syllabusNumber: number;
  id: string;
  subjectId: Jee2027SubjectId;
  subjectName: 'Physics' | 'Chemistry' | 'Mathematics';
  chapterName: string;
  classLabel: Jee2027ClassLabel;
  branch?: string;
  examScope: Jee2027ExamScope;
  topicsSummary: string;
  order: number;
  weightageMarks: number;
  difficulty: ChapterDifficulty;
}

export interface Jee2027BatchGuideline {
  cohortId: 'class-11-jee' | 'class-12-jee' | 'jee-dropper';
  title: string;
  numberingRule: string;
  breakdownSummary: string;
  policyNote: string;
  totalChapters: number;
  physicsCount: number;
  chemistryCount: number;
  mathematicsCount: number;
}

export const JEE_2027_BATCH_GUIDELINES: Record<
  'class-11-jee' | 'class-12-jee' | 'jee-dropper',
  Jee2027BatchGuideline
> = {
  'class-11-jee': {
    cohortId: 'class-11-jee',
    title: 'Class 11th Batch',
    numberingRule: 'Starts from Ch. 1 for each subject',
    breakdownSummary: 'Physics: Ch. 1–18 + Common · Chemistry: Ch. 1–16 · Maths: Ch. 1–15',
    policyNote: 'Notes, Formula Sheets, Mind Maps, PYQs & DPPs',
    totalChapters: 50,
    physicsCount: 19,
    chemistryCount: 16,
    mathematicsCount: 15,
  },
  'class-12-jee': {
    cohortId: 'class-12-jee',
    title: 'Class 12th Batch',
    numberingRule: 'Restarts from Ch. 1 for each subject',
    breakdownSummary: 'Physics: Ch. 1–14 + Common · Chemistry: Ch. 1–17 · Maths: Ch. 1–15',
    policyNote: 'Notes, Formula Sheets, Mind Maps, PYQs & DPPs',
    totalChapters: 47,
    physicsCount: 15,
    chemistryCount: 17,
    mathematicsCount: 15,
  },
  'jee-dropper': {
    cohortId: 'jee-dropper',
    title: 'Dropper Batch (11th + 12th Combined)',
    numberingRule: 'Complete 96-chapter continuous sequence (#1–#96)',
    breakdownSummary: 'Physics: 33 · Chemistry: 33 · Mathematics: 30',
    policyNote: 'Notes, Formula Sheets, Mind Maps, PYQs & DPPs',
    totalChapters: 96,
    physicsCount: 33,
    chemistryCount: 33,
    mathematicsCount: 30,
  },
};

export interface Jee2027KeyNote {
  id: string;
  topic: string;
  note: string;
}

export const JEE_2027_PCM_KEY_NOTES: Jee2027KeyNote[] = [
  {
    id: 'note-chemical-bonding',
    topic: 'Chemical Bonding',
    note: 'Coaching mein Inorganic mein padhaya jaata hai, jabki NTA JEE Main 2027 Syllabus mein ise Physical Chemistry (Unit 3) ke andar rakha gaya hai.',
  },
  {
    id: 'note-p-block',
    topic: 'p-Block Elements',
    note: 'JEE Main 2027 mein reduced hai (general electronic configuration, periodic trends aur first-element unique behaviour), jabki JEE Advanced mein detail mein aata hai.',
  },
  {
    id: 'note-sot',
    topic: 'Solution of Triangles (SOT)',
    note: 'JEE Main aur JEE Advanced dono ke current syllabus se hat chuka hai.',
  },
];

const JEE_11 = ['class-11-jee', 'jee-dropper'];
const JEE_12 = ['class-12-jee', 'jee-dropper'];
const JEE_11_12 = ['class-11-jee', 'class-12-jee', 'jee-dropper'];

function cohortsForClass(classLabel: Jee2027ClassLabel): string[] {
  if (classLabel === '11th') return [...JEE_11];
  if (classLabel === '12th') return [...JEE_12];
  return [...JEE_11_12];
}

export const JEE_2027_PCM_SYLLABUS_ENTRIES: Jee2027SyllabusEntry[] = [
  // =========================================================================
  // PHYSICS — 33 CHAPTERS (#1 to #33)
  // =========================================================================
  {
    syllabusNumber: 1,
    id: 'chap-jee27-phy-01',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Basic Maths & Vectors',
    classLabel: '11th',
    branch: 'Mechanics',
    examScope: 'Main + Adv',
    topicsSummary: 'Scalars, Vectors, Dot & Cross Product, Resolution',
    order: 1,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 2,
    id: 'chap-jee27-phy-02',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Units and Measurements',
    classLabel: '11th',
    branch: 'Mechanics',
    examScope: 'Main + Adv',
    topicsSummary: 'SI Units, Dimensions, Significant Figures, Errors',
    order: 2,
    weightageMarks: 8,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 3,
    id: 'chap-jee27-phy-03',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Motion in a Straight Line (1D)',
    classLabel: '11th',
    branch: 'Mechanics',
    examScope: 'Main + Adv',
    topicsSummary: 'Speed, Velocity, Acceleration, Equations, Graphs, 1D Relative Velocity',
    order: 3,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 4,
    id: 'chap-jee27-phy-04',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Motion in a Plane (2D)',
    classLabel: '11th',
    branch: 'Mechanics',
    examScope: 'Main + Adv',
    topicsSummary: 'Projectile Motion, 2D Relative Velocity (River-Boat, Rain-Man)',
    order: 4,
    weightageMarks: 4,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 5,
    id: 'chap-jee27-phy-05',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Laws of Motion & Friction',
    classLabel: '11th',
    branch: 'Mechanics',
    examScope: 'Main + Adv',
    topicsSummary: "Newton's Laws, Momentum, Impulse, Equilibrium, Friction",
    order: 5,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 6,
    id: 'chap-jee27-phy-06',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Circular Motion',
    classLabel: '11th',
    branch: 'Mechanics',
    examScope: 'Main + Adv',
    topicsSummary: 'Uniform/Non-Uniform Circular Motion, Banking of Roads, Vertical Circle',
    order: 6,
    weightageMarks: 4,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 7,
    id: 'chap-jee27-phy-07',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Work, Energy and Power',
    classLabel: '11th',
    branch: 'Mechanics',
    examScope: 'Main + Adv',
    topicsSummary: 'Work-Energy Theorem, Spring Potential Energy, Power',
    order: 7,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 8,
    id: 'chap-jee27-phy-08',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Centre of Mass & Collisions',
    classLabel: '11th',
    branch: 'Mechanics',
    examScope: 'Main + Adv',
    topicsSummary: 'Centre of Mass, Conservation of Momentum, 1D & 2D Collisions',
    order: 8,
    weightageMarks: 4,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 9,
    id: 'chap-jee27-phy-09',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Rotational Motion',
    classLabel: '11th',
    branch: 'Mechanics',
    examScope: 'Main + Adv',
    topicsSummary: 'Torque, Moment of Inertia, Axis Theorems, Angular Momentum, Rigid Body',
    order: 9,
    weightageMarks: 8,
    difficulty: 'Tough',
  },
  {
    syllabusNumber: 10,
    id: 'chap-jee27-phy-10',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Gravitation',
    classLabel: '11th',
    branch: 'Mechanics',
    examScope: 'Main + Adv',
    topicsSummary: "Universal Law, Variation of g, Kepler's Laws, Escape/Orbital Velocity, Satellites",
    order: 10,
    weightageMarks: 8,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 11,
    id: 'chap-jee27-phy-11',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Mechanical Properties of Solids',
    classLabel: '11th',
    branch: 'Properties of Matter',
    examScope: 'Main + Adv',
    topicsSummary: "Elasticity, Stress-Strain Curve, Hooke's Law, Elastic Moduli",
    order: 11,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 12,
    id: 'chap-jee27-phy-12',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Mechanical Properties of Fluids',
    classLabel: '11th',
    branch: 'Properties of Matter',
    examScope: 'Main + Adv',
    topicsSummary: "Pascal's Law, Bernoulli's Principle, Viscosity, Stokes' Law, Surface Tension",
    order: 12,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 13,
    id: 'chap-jee27-phy-13',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Thermal Properties of Matter',
    classLabel: '11th',
    branch: 'Thermal Physics',
    examScope: 'Main + Adv',
    topicsSummary: 'Temperature, Thermal Expansion, Specific Heat, Calorimetry, Latent Heat',
    order: 13,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 14,
    id: 'chap-jee27-phy-14',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Heat Transfer',
    classLabel: '11th',
    branch: 'Thermal Physics',
    examScope: 'Main + Adv',
    topicsSummary: 'Conduction, Convection, Radiation',
    order: 14,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 15,
    id: 'chap-jee27-phy-15',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Kinetic Theory of Gases (KTG)',
    classLabel: '11th',
    branch: 'Thermal Physics',
    examScope: 'Main + Adv',
    topicsSummary: 'Ideal Gas Equation, RMS Speed, Degrees of Freedom, Equipartition, Mean Free Path',
    order: 15,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 16,
    id: 'chap-jee27-phy-16',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Thermodynamics',
    classLabel: '11th',
    branch: 'Thermal Physics',
    examScope: 'Main + Adv',
    topicsSummary: 'Zeroth, First & Second Law, Internal Energy, Isothermal & Adiabatic Processes',
    order: 16,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 17,
    id: 'chap-jee27-phy-17',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Simple Harmonic Motion (SHM)',
    classLabel: '11th',
    branch: 'Oscillations & Waves',
    examScope: 'Main + Adv',
    topicsSummary: 'Periodic Motion, SHM Equation, Spring-Block, Simple Pendulum, Energy',
    order: 17,
    weightageMarks: 4,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 18,
    id: 'chap-jee27-phy-18',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Waves',
    classLabel: '11th',
    branch: 'Oscillations & Waves',
    examScope: 'Main + Adv',
    topicsSummary: 'Longitudinal & Transverse Waves, Superposition, Standing Waves, Beats',
    order: 18,
    weightageMarks: 4,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 19,
    id: 'chap-jee27-phy-19',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Electrostatics',
    classLabel: '12th',
    branch: 'Electromagnetism',
    examScope: 'Main + Adv',
    topicsSummary: "Coulomb's Law, Electric Field, Dipole, Flux, Gauss's Law, Potential",
    order: 19,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 20,
    id: 'chap-jee27-phy-20',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Capacitance',
    classLabel: '12th',
    branch: 'Electromagnetism',
    examScope: 'Main + Adv',
    topicsSummary: 'Conductors, Dielectrics, Parallel Plate Capacitors, Combinations, Energy',
    order: 20,
    weightageMarks: 4,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 21,
    id: 'chap-jee27-phy-21',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Current Electricity',
    classLabel: '12th',
    branch: 'Electromagnetism',
    examScope: 'Main + Adv',
    topicsSummary: "Drift Velocity, Ohm's Law, Resistance, Kirchhoff's Laws, Wheatstone Bridge, Cells",
    order: 21,
    weightageMarks: 12,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 22,
    id: 'chap-jee27-phy-22',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Moving Charges and Magnetism',
    classLabel: '12th',
    branch: 'Electromagnetism',
    examScope: 'Main + Adv',
    topicsSummary: "Biot-Savart Law, Ampere's Law, Magnetic Force, Torque on Loop, Galvanometer",
    order: 22,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 23,
    id: 'chap-jee27-phy-23',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Magnetism and Matter',
    classLabel: '12th',
    branch: 'Electromagnetism',
    examScope: 'Main + Adv',
    topicsSummary: 'Bar Magnet, Magnetic Dipole Moment, Para/Dia/Ferromagnetic Materials',
    order: 23,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 24,
    id: 'chap-jee27-phy-24',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Electromagnetic Induction (EMI)',
    classLabel: '12th',
    branch: 'Electromagnetism',
    examScope: 'Main + Adv',
    topicsSummary: "Faraday's Law, Lenz's Law, Motional EMF, Self & Mutual Inductance",
    order: 24,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 25,
    id: 'chap-jee27-phy-25',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Alternating Current (AC)',
    classLabel: '12th',
    branch: 'Electromagnetism',
    examScope: 'Main + Adv',
    topicsSummary: 'Peak & RMS Values, LCR Series Circuit, Resonance, Power, Transformer',
    order: 25,
    weightageMarks: 8,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 26,
    id: 'chap-jee27-phy-26',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Electromagnetic Waves',
    classLabel: '12th',
    branch: 'Electromagnetism',
    examScope: 'Main + Adv',
    topicsSummary: 'Displacement Current, Characteristics of EM Waves, EM Spectrum',
    order: 26,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 27,
    id: 'chap-jee27-phy-27',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Ray Optics & Optical Instruments',
    classLabel: '12th',
    branch: 'Optics',
    examScope: 'Main + Adv',
    topicsSummary: 'Reflection, Refraction, TIR, Lenses, Prism, Microscope & Telescope',
    order: 27,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 28,
    id: 'chap-jee27-phy-28',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Wave Optics',
    classLabel: '12th',
    branch: 'Optics',
    examScope: 'Main + Adv',
    topicsSummary: "Huygens' Principle, Interference (YDSE), Diffraction, Polarization, Brewster's Law",
    order: 28,
    weightageMarks: 4,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 29,
    id: 'chap-jee27-phy-29',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Dual Nature of Radiation & Matter',
    classLabel: '12th',
    branch: 'Modern Physics',
    examScope: 'Main + Adv',
    topicsSummary: "Photoelectric Effect, Einstein's Equation, de Broglie Wavelength",
    order: 29,
    weightageMarks: 8,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 30,
    id: 'chap-jee27-phy-30',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Atoms',
    classLabel: '12th',
    branch: 'Modern Physics',
    examScope: 'Main + Adv',
    topicsSummary: "Rutherford & Bohr's Model, Hydrogen Spectrum, Energy Levels",
    order: 30,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 31,
    id: 'chap-jee27-phy-31',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Nuclei',
    classLabel: '12th',
    branch: 'Modern Physics',
    examScope: 'Main + Adv',
    topicsSummary: 'Composition, Mass Defect, Binding Energy, Nuclear Fission & Fusion',
    order: 31,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 32,
    id: 'chap-jee27-phy-32',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Semiconductor Electronics',
    classLabel: '12th',
    branch: 'Electronics',
    examScope: 'Main + Adv',
    topicsSummary: 'Semiconductors, p-n Junction Diode, Rectifier, Zener/LED/Photodiode, Logic Gates',
    order: 32,
    weightageMarks: 8,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 33,
    id: 'chap-jee27-phy-33',
    subjectId: 'subj-physics',
    subjectName: 'Physics',
    chapterName: 'Experimental Skills',
    classLabel: '11th & 12th',
    branch: 'Practical Physics',
    examScope: 'Main + Adv',
    topicsSummary: 'Vernier Callipers, Screw Gauge, Pendulum, Meter Bridge, Focal Length, Resonance Tube',
    order: 33,
    weightageMarks: 4,
    difficulty: 'Easy',
  },

  // =========================================================================
  // CHEMISTRY — 33 CHAPTERS (#34 to #66)
  // =========================================================================
  {
    syllabusNumber: 34,
    id: 'chap-jee27-chem-01',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Some Basic Concepts of Chemistry (Mole Concept)',
    classLabel: '11th',
    branch: 'Physical',
    examScope: 'Main + Adv',
    topicsSummary: 'Physical · Main + Adv',
    order: 1,
    weightageMarks: 8,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 35,
    id: 'chap-jee27-chem-02',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Structure of Atom (Atomic Structure)',
    classLabel: '11th',
    branch: 'Physical',
    examScope: 'Main + Adv',
    topicsSummary: 'Physical · Main + Adv',
    order: 2,
    weightageMarks: 8,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 36,
    id: 'chap-jee27-chem-03',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'States of Matter (Gases & Liquids)',
    classLabel: '11th',
    branch: 'Physical',
    examScope: 'Adv Only',
    topicsSummary: 'Physical · Adv Only',
    order: 3,
    weightageMarks: 4,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 37,
    id: 'chap-jee27-chem-04',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Chemical Thermodynamics & Thermochemistry',
    classLabel: '11th',
    branch: 'Physical',
    examScope: 'Main + Adv',
    topicsSummary: 'Physical · Main + Adv',
    order: 4,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 38,
    id: 'chap-jee27-chem-05',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Chemical Equilibrium',
    classLabel: '11th',
    branch: 'Physical',
    examScope: 'Main + Adv',
    topicsSummary: 'Physical · Main + Adv',
    order: 5,
    weightageMarks: 4,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 39,
    id: 'chap-jee27-chem-06',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Ionic Equilibrium',
    classLabel: '11th',
    branch: 'Physical',
    examScope: 'Main + Adv',
    topicsSummary: 'Physical · Main + Adv',
    order: 6,
    weightageMarks: 4,
    difficulty: 'Tough',
  },
  {
    syllabusNumber: 40,
    id: 'chap-jee27-chem-07',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Redox Reactions',
    classLabel: '11th',
    branch: 'Physical',
    examScope: 'Main + Adv',
    topicsSummary: 'Physical · Main + Adv',
    order: 7,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 41,
    id: 'chap-jee27-chem-08',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Classification of Elements and Periodicity in Properties',
    classLabel: '11th',
    branch: 'Inorganic',
    examScope: 'Main + Adv',
    topicsSummary: 'Inorganic · Main + Adv',
    order: 8,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 42,
    id: 'chap-jee27-chem-09',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Chemical Bonding and Molecular Structure',
    classLabel: '11th',
    branch: 'Inorganic*',
    examScope: 'Main + Adv',
    topicsSummary: 'Inorganic* · Main + Adv',
    order: 9,
    weightageMarks: 12,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 43,
    id: 'chap-jee27-chem-10',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Hydrogen',
    classLabel: '11th',
    branch: 'Inorganic',
    examScope: 'Adv Only',
    topicsSummary: 'Inorganic · Adv Only',
    order: 10,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 44,
    id: 'chap-jee27-chem-11',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 's-Block Elements',
    classLabel: '11th',
    branch: 'Inorganic',
    examScope: 'Adv Only',
    topicsSummary: 'Inorganic · Adv Only',
    order: 11,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 45,
    id: 'chap-jee27-chem-12',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'p-Block Elements (Group 13 & 14)',
    classLabel: '11th',
    branch: 'Inorganic',
    examScope: 'Main + Adv',
    topicsSummary: 'Inorganic · Main + Adv',
    order: 12,
    weightageMarks: 4,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 46,
    id: 'chap-jee27-chem-13',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Environmental Chemistry',
    classLabel: '11th',
    branch: 'Inorganic / General',
    examScope: 'Adv Only',
    topicsSummary: 'Inorganic / General · Adv Only',
    order: 13,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 47,
    id: 'chap-jee27-chem-14',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Some Basic Principles of Organic Chemistry (IUPAC, GOC & Isomerism)',
    classLabel: '11th',
    branch: 'Organic',
    examScope: 'Main + Adv',
    topicsSummary: 'Organic · Main + Adv',
    order: 14,
    weightageMarks: 12,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 48,
    id: 'chap-jee27-chem-15',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Purification and Characterisation of Organic Compounds (POC)',
    classLabel: '11th',
    branch: 'Organic',
    examScope: 'Main + Adv',
    topicsSummary: 'Organic · Main + Adv',
    order: 15,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 49,
    id: 'chap-jee27-chem-16',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Hydrocarbons (Alkanes, Alkenes, Alkynes & Benzene)',
    classLabel: '11th',
    branch: 'Organic',
    examScope: 'Main + Adv',
    topicsSummary: 'Organic · Main + Adv',
    order: 16,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 50,
    id: 'chap-jee27-chem-17',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Solid State',
    classLabel: '12th',
    branch: 'Physical',
    examScope: 'Adv Only',
    topicsSummary: 'Physical · Adv Only',
    order: 17,
    weightageMarks: 4,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 51,
    id: 'chap-jee27-chem-18',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Solutions',
    classLabel: '12th',
    branch: 'Physical',
    examScope: 'Main + Adv',
    topicsSummary: 'Physical · Main + Adv',
    order: 18,
    weightageMarks: 8,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 52,
    id: 'chap-jee27-chem-19',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Electrochemistry',
    classLabel: '12th',
    branch: 'Physical',
    examScope: 'Main + Adv',
    topicsSummary: 'Physical · Main + Adv',
    order: 19,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 53,
    id: 'chap-jee27-chem-20',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Chemical Kinetics',
    classLabel: '12th',
    branch: 'Physical',
    examScope: 'Main + Adv',
    topicsSummary: 'Physical · Main + Adv',
    order: 20,
    weightageMarks: 8,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 54,
    id: 'chap-jee27-chem-21',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Surface Chemistry',
    classLabel: '12th',
    branch: 'Physical',
    examScope: 'Adv Only',
    topicsSummary: 'Physical · Adv Only',
    order: 21,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 55,
    id: 'chap-jee27-chem-22',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'General Principles and Processes of Isolation of Metals (Metallurgy)',
    classLabel: '12th',
    branch: 'Inorganic',
    examScope: 'Adv Only',
    topicsSummary: 'Inorganic · Adv Only',
    order: 22,
    weightageMarks: 4,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 56,
    id: 'chap-jee27-chem-23',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'p-Block Elements (Group 15, 16, 17 & 18)',
    classLabel: '12th',
    branch: 'Inorganic',
    examScope: 'Main + Adv',
    topicsSummary: 'Inorganic · Main + Adv',
    order: 23,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 57,
    id: 'chap-jee27-chem-24',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'd- and f-Block Elements',
    classLabel: '12th',
    branch: 'Inorganic',
    examScope: 'Main + Adv',
    topicsSummary: 'Inorganic · Main + Adv',
    order: 24,
    weightageMarks: 8,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 58,
    id: 'chap-jee27-chem-25',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Co-ordination Compounds',
    classLabel: '12th',
    branch: 'Inorganic',
    examScope: 'Main + Adv',
    topicsSummary: 'Inorganic · Main + Adv',
    order: 25,
    weightageMarks: 12,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 59,
    id: 'chap-jee27-chem-26',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Principles Related to Practical Chemistry & Salt Analysis',
    classLabel: '12th',
    branch: 'Inorganic / Practical',
    examScope: 'Main + Adv',
    topicsSummary: 'Inorganic / Practical · Main + Adv',
    order: 26,
    weightageMarks: 4,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 60,
    id: 'chap-jee27-chem-27',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Haloalkanes and Haloarenes (Compounds Containing Halogens)',
    classLabel: '12th',
    branch: 'Organic',
    examScope: 'Main + Adv',
    topicsSummary: 'Organic · Main + Adv',
    order: 27,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 61,
    id: 'chap-jee27-chem-28',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Alcohols, Phenols and Ethers',
    classLabel: '12th',
    branch: 'Organic',
    examScope: 'Main + Adv',
    topicsSummary: 'Organic · Main + Adv',
    order: 28,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 62,
    id: 'chap-jee27-chem-29',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Aldehydes, Ketones and Carboxylic Acids',
    classLabel: '12th',
    branch: 'Organic',
    examScope: 'Main + Adv',
    topicsSummary: 'Organic · Main + Adv',
    order: 29,
    weightageMarks: 12,
    difficulty: 'Tough',
  },
  {
    syllabusNumber: 63,
    id: 'chap-jee27-chem-30',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Amines (Compounds Containing Nitrogen)',
    classLabel: '12th',
    branch: 'Organic',
    examScope: 'Main + Adv',
    topicsSummary: 'Organic · Main + Adv',
    order: 30,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 64,
    id: 'chap-jee27-chem-31',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Biomolecules',
    classLabel: '12th',
    branch: 'Organic',
    examScope: 'Main + Adv',
    topicsSummary: 'Organic · Main + Adv',
    order: 31,
    weightageMarks: 8,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 65,
    id: 'chap-jee27-chem-32',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Polymers',
    classLabel: '12th',
    branch: 'Organic',
    examScope: 'Adv Only',
    topicsSummary: 'Organic · Adv Only',
    order: 32,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 66,
    id: 'chap-jee27-chem-33',
    subjectId: 'subj-chemistry',
    subjectName: 'Chemistry',
    chapterName: 'Chemistry in Everyday Life',
    classLabel: '12th',
    branch: 'Organic',
    examScope: 'Adv Only',
    topicsSummary: 'Organic · Adv Only',
    order: 33,
    weightageMarks: 4,
    difficulty: 'Easy',
  },

  // =========================================================================
  // MATHEMATICS — 30 CHAPTERS (#67 to #96)
  // =========================================================================
  {
    syllabusNumber: 67,
    id: 'chap-jee27-math-01',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Basic Mathematics & Logarithms',
    classLabel: '11th',
    branch: 'Algebra',
    examScope: 'Foundation + Adv',
    topicsSummary: 'Algebra · Foundation + Adv',
    order: 1,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 68,
    id: 'chap-jee27-math-02',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Sets',
    classLabel: '11th',
    branch: 'Algebra',
    examScope: 'Main + Adv',
    topicsSummary: 'Algebra · Main + Adv',
    order: 2,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 69,
    id: 'chap-jee27-math-03',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Quadratic Equations',
    classLabel: '11th',
    branch: 'Algebra',
    examScope: 'Main + Adv',
    topicsSummary: 'Algebra · Main + Adv',
    order: 3,
    weightageMarks: 8,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 70,
    id: 'chap-jee27-math-04',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Sequence and Series',
    classLabel: '11th',
    branch: 'Algebra',
    examScope: 'Main + Adv',
    topicsSummary: 'Algebra · Main + Adv',
    order: 4,
    weightageMarks: 8,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 71,
    id: 'chap-jee27-math-05',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Trigonometric Ratios & Identities',
    classLabel: '11th',
    branch: 'Trigonometry',
    examScope: 'Main + Adv',
    topicsSummary: 'Trigonometry · Main + Adv',
    order: 5,
    weightageMarks: 4,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 72,
    id: 'chap-jee27-math-06',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Trigonometric Equations',
    classLabel: '11th',
    branch: 'Trigonometry',
    examScope: 'Foundation + Adv',
    topicsSummary: 'Trigonometry · Foundation + Adv',
    order: 6,
    weightageMarks: 4,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 73,
    id: 'chap-jee27-math-07',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Complex Numbers',
    classLabel: '11th',
    branch: 'Algebra',
    examScope: 'Main + Adv',
    topicsSummary: 'Algebra · Main + Adv',
    order: 7,
    weightageMarks: 8,
    difficulty: 'Tough',
  },
  {
    syllabusNumber: 74,
    id: 'chap-jee27-math-08',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Permutations and Combinations (P&C)',
    classLabel: '11th',
    branch: 'Algebra',
    examScope: 'Main + Adv',
    topicsSummary: 'Algebra · Main + Adv',
    order: 8,
    weightageMarks: 8,
    difficulty: 'Tough',
  },
  {
    syllabusNumber: 75,
    id: 'chap-jee27-math-09',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Binomial Theorem',
    classLabel: '11th',
    branch: 'Algebra',
    examScope: 'Main + Adv',
    topicsSummary: 'Algebra · Main + Adv',
    order: 9,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 76,
    id: 'chap-jee27-math-10',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Straight Lines',
    classLabel: '11th',
    branch: 'Coordinate Geometry',
    examScope: 'Main + Adv',
    topicsSummary: 'Coordinate Geometry · Main + Adv',
    order: 10,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 77,
    id: 'chap-jee27-math-11',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Circles',
    classLabel: '11th',
    branch: 'Coordinate Geometry',
    examScope: 'Main + Adv',
    topicsSummary: 'Coordinate Geometry · Main + Adv',
    order: 11,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 78,
    id: 'chap-jee27-math-12',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Parabola',
    classLabel: '11th',
    branch: 'Coordinate Geometry',
    examScope: 'Main + Adv',
    topicsSummary: 'Coordinate Geometry · Main + Adv',
    order: 12,
    weightageMarks: 4,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 79,
    id: 'chap-jee27-math-13',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Ellipse',
    classLabel: '11th',
    branch: 'Coordinate Geometry',
    examScope: 'Main + Adv',
    topicsSummary: 'Coordinate Geometry · Main + Adv',
    order: 13,
    weightageMarks: 4,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 80,
    id: 'chap-jee27-math-14',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Hyperbola',
    classLabel: '11th',
    branch: 'Coordinate Geometry',
    examScope: 'Main + Adv',
    topicsSummary: 'Coordinate Geometry · Main + Adv',
    order: 14,
    weightageMarks: 4,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 81,
    id: 'chap-jee27-math-15',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Statistics',
    classLabel: '11th',
    branch: 'Algebra / Stats',
    examScope: 'Main + Adv',
    topicsSummary: 'Algebra / Stats · Main + Adv',
    order: 15,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 82,
    id: 'chap-jee27-math-16',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Relations and Functions',
    classLabel: '12th',
    branch: 'Calculus / Algebra',
    examScope: 'Main + Adv',
    topicsSummary: 'Calculus / Algebra · Main + Adv',
    order: 16,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 83,
    id: 'chap-jee27-math-17',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Inverse Trigonometric Functions (ITF)',
    classLabel: '12th',
    branch: 'Trigonometry',
    examScope: 'Main + Adv',
    topicsSummary: 'Trigonometry · Main + Adv',
    order: 17,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 84,
    id: 'chap-jee27-math-18',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Matrices',
    classLabel: '12th',
    branch: 'Algebra',
    examScope: 'Main + Adv',
    topicsSummary: 'Algebra · Main + Adv',
    order: 18,
    weightageMarks: 8,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 85,
    id: 'chap-jee27-math-19',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Determinants',
    classLabel: '12th',
    branch: 'Algebra',
    examScope: 'Main + Adv',
    topicsSummary: 'Algebra · Main + Adv',
    order: 19,
    weightageMarks: 8,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 86,
    id: 'chap-jee27-math-20',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Limits',
    classLabel: '12th',
    branch: 'Calculus',
    examScope: 'Main + Adv',
    topicsSummary: 'Calculus · Main + Adv',
    order: 20,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 87,
    id: 'chap-jee27-math-21',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Continuity and Differentiability',
    classLabel: '12th',
    branch: 'Calculus',
    examScope: 'Main + Adv',
    topicsSummary: 'Calculus · Main + Adv',
    order: 21,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 88,
    id: 'chap-jee27-math-22',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Method of Differentiation (MOD)',
    classLabel: '12th',
    branch: 'Calculus',
    examScope: 'Main + Adv',
    topicsSummary: 'Calculus · Main + Adv',
    order: 22,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 89,
    id: 'chap-jee27-math-23',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Application of Derivatives (AOD)',
    classLabel: '12th',
    branch: 'Calculus',
    examScope: 'Main + Adv',
    topicsSummary: 'Calculus · Main + Adv',
    order: 23,
    weightageMarks: 8,
    difficulty: 'Tough',
  },
  {
    syllabusNumber: 90,
    id: 'chap-jee27-math-24',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Indefinite Integration',
    classLabel: '12th',
    branch: 'Calculus',
    examScope: 'Main + Adv',
    topicsSummary: 'Calculus · Main + Adv',
    order: 24,
    weightageMarks: 4,
    difficulty: 'Tough',
  },
  {
    syllabusNumber: 91,
    id: 'chap-jee27-math-25',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Definite Integration',
    classLabel: '12th',
    branch: 'Calculus',
    examScope: 'Main + Adv',
    topicsSummary: 'Calculus · Main + Adv',
    order: 25,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 92,
    id: 'chap-jee27-math-26',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Area Under Curves (AUC)',
    classLabel: '12th',
    branch: 'Calculus',
    examScope: 'Main + Adv',
    topicsSummary: 'Calculus · Main + Adv',
    order: 26,
    weightageMarks: 4,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 93,
    id: 'chap-jee27-math-27',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Differential Equations',
    classLabel: '12th',
    branch: 'Calculus',
    examScope: 'Main + Adv',
    topicsSummary: 'Calculus · Main + Adv',
    order: 27,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
  {
    syllabusNumber: 94,
    id: 'chap-jee27-math-28',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Vector Algebra',
    classLabel: '12th',
    branch: 'Vector & 3D',
    examScope: 'Main + Adv',
    topicsSummary: 'Vector & 3D · Main + Adv',
    order: 28,
    weightageMarks: 8,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 95,
    id: 'chap-jee27-math-29',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Three-Dimensional (3D) Geometry',
    classLabel: '12th',
    branch: 'Vector & 3D',
    examScope: 'Main + Adv',
    topicsSummary: 'Vector & 3D · Main + Adv',
    order: 29,
    weightageMarks: 12,
    difficulty: 'Easy',
  },
  {
    syllabusNumber: 96,
    id: 'chap-jee27-math-30',
    subjectId: 'subj-mathematics',
    subjectName: 'Mathematics',
    chapterName: 'Probability',
    classLabel: '12th',
    branch: 'Algebra / Stats',
    examScope: 'Main + Adv',
    topicsSummary: 'Algebra / Stats · Main + Adv',
    order: 30,
    weightageMarks: 8,
    difficulty: 'Moderate',
  },
];

/**
 * Assigns per-class chapter numbering per the JEE 2027 Batch Organization Guidelines:
 * - Class 11th Batch: starts from Ch. 1 for each subject (Phy 1–18, Chem 1–16, Math 1–15)
 * - Class 12th Batch: restarts from Ch. 1 for each subject (Phy 1–14, Chem 1–17, Math 1–15)
 * - Combined 11th & 12th (Experimental Skills): labeled 'Common' in Class 11th & 12th batches
 */
const classCounterBySubjectAndLevel = new Map<string, number>();

export const JEE_2027_PCM_CHAPTERS: ChapterRecord[] = JEE_2027_PCM_SYLLABUS_ENTRIES.map((e) => {
  let classChapterNumber: number | null = null;
  let classChapterLabel = 'Common';

  if (e.classLabel === '11th' || e.classLabel === '12th') {
    const key = `${e.subjectId}::${e.classLabel}`;
    const nextNum = (classCounterBySubjectAndLevel.get(key) ?? 0) + 1;
    classCounterBySubjectAndLevel.set(key, nextNum);
    classChapterNumber = nextNum;
    classChapterLabel = `Ch. ${nextNum}`;
  }

  return {
    id: e.id,
    subjectId: e.subjectId,
    name: `${String(e.order).padStart(2, '0')}. ${e.chapterName}`,
    order: e.order,
    cohorts: cohortsForClass(e.classLabel),
    weightageMarks: e.weightageMarks,
    difficulty: e.difficulty,
    syllabusNumber: e.syllabusNumber,
    classChapterNumber,
    classChapterLabel,
    classLabel: e.classLabel,
    branch: e.branch,
    examScope: e.examScope,
    topicsSummary: e.topicsSummary,
  };
});

export const JEE_2027_PCM_COUNTS = {
  total: JEE_2027_PCM_SYLLABUS_ENTRIES.length,
  physics: JEE_2027_PCM_SYLLABUS_ENTRIES.filter((e) => e.subjectId === 'subj-physics').length,
  chemistry: JEE_2027_PCM_SYLLABUS_ENTRIES.filter((e) => e.subjectId === 'subj-chemistry').length,
  mathematics: JEE_2027_PCM_SYLLABUS_ENTRIES.filter((e) => e.subjectId === 'subj-mathematics').length,
} as const;

export const JEE_COHORT_IDS = new Set(['class-11-jee', 'class-12-jee', 'jee-dropper']);

export function isJeeCohort(cohortId: string): boolean {
  return JEE_COHORT_IDS.has(cohortId);
}

export interface ChapterDisplayBadge {
  primaryBadge: string;
  secondaryTag?: string;
  masterTag?: string;
}

/**
 * Returns the batch-accurate chapter badge according to the JEE 2027 Master Syllabus Guidelines:
 * - Class 11th Batch: Ch. 1..18 (Phy), Common (Experimental Skills), Ch. 1..16 (Chem), Ch. 1..15 (Math)
 * - Class 12th Batch: Restarts from Ch. 1 (Ch. 1..14 Phy, Common, Ch. 1..17 Chem, Ch. 1..15 Math)
 * - Dropper Batch: Continuous Master sequence (#01..#96) with Class 11th / 12th / Common context
 */
export function getChapterDisplayBadge(
  chapter: Pick<ChapterRecord, 'classChapterLabel' | 'classChapterNumber' | 'syllabusNumber' | 'classLabel'>,
  selectedCohort: string,
  fallbackIndex = 0
): ChapterDisplayBadge {
  const masterTag = chapter.syllabusNumber
    ? `#${String(chapter.syllabusNumber).padStart(2, '0')}`
    : undefined;

  if (selectedCohort === 'class-11-jee' || selectedCohort === 'class-12-jee') {
    if (chapter.classChapterLabel) {
      return {
        primaryBadge: chapter.classChapterLabel,
        secondaryTag: chapter.classLabel === '11th & 12th' ? '11th & 12th' : undefined,
        masterTag,
      };
    }
    return {
      primaryBadge: `Ch. ${fallbackIndex + 1}`,
      secondaryTag: chapter.classLabel,
      masterTag,
    };
  }

  if (selectedCohort === 'jee-dropper') {
    return {
      primaryBadge: masterTag ?? `CH ${String(fallbackIndex + 1).padStart(2, '0')}`,
      secondaryTag: chapter.classLabel,
      masterTag: chapter.classChapterLabel,
    };
  }

  return {
    primaryBadge: masterTag ?? `CH ${String(fallbackIndex + 1).padStart(2, '0')}`,
    secondaryTag: chapter.classLabel,
  };
}

/**
 * Formats a chapter option label for admin dropdowns so admins can see both the
 * per-class chapter number (Ch. X) and continuous Master number (#N).
 */
export function formatAdminChapterOptionLabel(
  chapter: Pick<ChapterRecord, 'name' | 'classChapterLabel' | 'classLabel' | 'syllabusNumber'>,
  cleanName: string
): string {
  if (chapter.classChapterLabel && chapter.syllabusNumber) {
    const classPart = chapter.classLabel ? `${chapter.classLabel} ` : '';
    return `[${classPart}${chapter.classChapterLabel} · #${chapter.syllabusNumber}] ${cleanName}`;
  }
  return chapter.name;
}

/**
 * Maps any study material into the 3 canonical JEE 2027 Latest-Only Study Material Policy buckets:
 * 'Notes' | 'Mindmaps' | 'DPPs', or returns null if it is an outdated/non-policy material type.
 */
export function classifyJeeMaterialPolicyCategory(
  material: Pick<StudyMaterialRecord, 'title' | 'sectionName' | 'resourceType' | 'mediaType'>
): JeeMaterialPolicyCategory | null {
  if (material.mediaType === 'video') return null;

  const resourceAndSection = `${material.resourceType ?? ''} ${material.sectionName ?? ''}`.toLowerCase();
  const titleLower = (material.title ?? '').toLowerCase();
  const combined = `${resourceAndSection} ${titleLower}`;

  if (/(mind[\s_-]?map|mindmaps?|concept[\s_-]?map|flowchart)/i.test(combined)) {
    return 'Mindmaps';
  }

  if (
    /(^|[^a-z])(dpps?|daily[\s_-]?practice|practice[\s_-]?problem|worksheet|assignment)([^a-z]|$)/i.test(
      combined
    )
  ) {
    return 'DPPs';
  }

  if (/(^|[^a-z])(pyqs?|previous[\s_-]?year|past[\s_-]?year|archive)([^a-z]|$)/i.test(combined)) {
    return 'PYQs';
  }

  if (/(formula|formulas|cheat[\s_-]?sheet|\bfs\b|equation[\s_-]?sheet)/i.test(combined)) {
    return 'Formula Sheets';
  }

  if (
    /(^|[^a-z])(notes?|short[\s_-]?notes?|concise[\s_-]?notes?|chapter[\s_-]?notes?|lecture[\s_-]?notes?|revision[\s_-]?notes?|handwritten[\s_-]?notes?)([^a-z]|$)/i.test(
      combined
    )
  ) {
    return 'Notes';
  }

  return 'Notes';
}

function extractTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (typeof val === 'object') {
    const rec = val as Record<string, unknown>;
    if (typeof rec.toMillis === 'function') {
      try {
        const ms = (rec.toMillis as () => number)();
        if (typeof ms === 'number' && Number.isFinite(ms)) return ms;
      } catch {
        // ignore
      }
    }
    if (typeof rec.seconds === 'number' && Number.isFinite(rec.seconds)) {
      const nanos = typeof rec.nanoseconds === 'number' ? rec.nanoseconds : 0;
      return rec.seconds * 1000 + Math.floor(nanos / 1_000_000);
    }
  }
  return 0;
}

function getMaterialRecencyScore(mat: StudyMaterialRecord): number {
  return Math.max(
    extractTimestampMs(mat.updatedAt),
    extractTimestampMs(mat.createdAtIso),
    extractTimestampMs(mat.createdAt)
  );
}

function getDppSlotKey(title: string): string {
  const match = title.match(/\bdpp[\s#_-]*0*(\d+)\b/i);
  if (match?.[1]) return `dpp-${match[1]}`;
  return 'latest';
}

/**
 * Enforces the JEE 2027 Master Syllabus Study Material Policy (Latest Only):
 * "Remove all old/outdated notes and keep only the latest Notes, Mindmaps, and DPPs for every chapter."
 *
 * - Non-JEE materials (NEET, CBSE, BSEB) are preserved completely untouched.
 * - For materials targeting JEE cohorts:
 *   1. Non-policy legacy JEE items (e.g. old formula sheets, outdated video links, legacy PYQ dumps)
 *      have their JEE cohorts removed (dropped entirely if JEE-only).
 *   2. For 'Notes' and 'Mindmaps': keeps ONLY the single latest uploaded item per chapter.
 *   3. For 'DPPs': keeps the latest uploaded item per distinct DPP slot (e.g. DPP 1, DPP 2, or latest unnumbered DPP).
 */
export function enforceLatestOnlyJeeMaterials(
  materials: StudyMaterialRecord[]
): StudyMaterialRecord[] {
  const bestBySlot = new Map<string, { index: number; score: number }>();
  const jeeEligibility: Array<{
    hasJee: boolean;
    category: JeeMaterialPolicyCategory | null;
    slotKey: string | null;
  }> = [];

  for (let i = 0; i < materials.length; i += 1) {
    const mat = materials[i];
    const hasJee = Array.isArray(mat.cohorts) && mat.cohorts.some((c) => JEE_COHORT_IDS.has(c));
    if (!hasJee) {
      jeeEligibility.push({ hasJee: false, category: null, slotKey: null });
      continue;
    }

    const category = classifyJeeMaterialPolicyCategory(mat);
    if (!category) {
      jeeEligibility.push({ hasJee: true, category: null, slotKey: null });
      continue;
    }

    const slotKey =
      category === 'DPPs'
        ? `${mat.chapterId}::DPPs::${getDppSlotKey(mat.title)}`
        : `${mat.chapterId}::${category}`;

    const score = getMaterialRecencyScore(mat);
    const prev = bestBySlot.get(slotKey);
    if (!prev || score > prev.score || (score === prev.score && i > prev.index)) {
      bestBySlot.set(slotKey, { index: i, score });
    }

    jeeEligibility.push({ hasJee: true, category, slotKey });
  }

  const result: StudyMaterialRecord[] = [];
  for (let i = 0; i < materials.length; i += 1) {
    const mat = materials[i];
    const info = jeeEligibility[i];

    if (!info.hasJee) {
      result.push(mat);
      continue;
    }

    const winner = info.slotKey ? bestBySlot.get(info.slotKey) : undefined;
    const isWinningLatestJee = Boolean(info.category && winner && winner.index === i);

    if (isWinningLatestJee) {
      result.push(mat);
      continue;
    }

    // Superseded/outdated or non-policy for JEE: strip JEE cohorts while preserving any non-JEE tracks
    const nonJeeCohorts = mat.cohorts.filter((c) => !JEE_COHORT_IDS.has(c));
    if (nonJeeCohorts.length > 0) {
      result.push({ ...mat, cohorts: nonJeeCohorts });
    }
  }

  return result;
}

