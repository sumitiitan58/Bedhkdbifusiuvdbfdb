export interface CurriculumChapterSpec {
  id: string;
  label: string;
  subject: 'Physics' | 'Chemistry' | 'Mathematics';
  gradeTrack: 'Class 11' | 'Class 12' | 'JEE/NEET Core';
  keywords: string[];
}

export const CURRICULUM_CHAPTERS: CurriculumChapterSpec[] = [
  {
    id: 'phy-kinematics',
    label: 'Kinematics & Laws of Motion',
    subject: 'Physics',
    gradeTrack: 'Class 11',
    keywords: ['kinematics', 'motion', 'velocity', 'acceleration', 'projectile', 'force', 'newton', 'friction', 'incline', 'momentum'],
  },
  {
    id: 'phy-gravitation-rot',
    label: 'Gravitation & Rotational Mechanics',
    subject: 'Physics',
    gradeTrack: 'Class 11',
    keywords: ['gravitation', 'escape', 'orbit', 'rotational', 'torque', 'inertia', 'angular', 'kepler', 'satellite'],
  },
  {
    id: 'phy-thermo',
    label: 'Thermodynamics & Waves',
    subject: 'Physics',
    gradeTrack: 'Class 11',
    keywords: ['thermo', 'carnot', 'heat', 'entropy', 'ideal gas', 'wave', 'doppler', 'shm', 'oscillation'],
  },
  {
    id: 'phy-electrostatics',
    label: 'Electrostatics & Capacitors',
    subject: 'Physics',
    gradeTrack: 'Class 12',
    keywords: ['electrostatic', 'gauss', 'flux', 'coulomb', 'capacitor', 'dipole', 'potential', 'charge', 'electric field'],
  },
  {
    id: 'phy-magnetism-optics',
    label: 'Magnetism, EMI & Optics',
    subject: 'Physics',
    gradeTrack: 'Class 12',
    keywords: ['magnet', 'faraday', 'lenz', 'induct', 'optics', 'lens', 'refraction', 'snell', 'ydse', 'photon', 'de broglie'],
  },
  {
    id: 'chem-physical',
    label: 'Atomic Structure & Chemical Kinetics',
    subject: 'Chemistry',
    gradeTrack: 'JEE/NEET Core',
    keywords: ['kinetics', 'half-life', 'arrhenius', 'nernst', 'electrochem', 'atomic', 'bohr', 'orbital', 'molar', 'ph', 'equilibrium'],
  },
  {
    id: 'chem-organic',
    label: 'Organic Mechanisms & Polymers',
    subject: 'Chemistry',
    gradeTrack: 'Class 12',
    keywords: ['organic', 'aldol', 'cannizzaro', 'sn1', 'sn2', 'benzene', 'aldehyde', 'ketone', 'alcohol', 'amine', 'grignard'],
  },
  {
    id: 'chem-inorganic',
    label: 'Coordination & Periodic Trends',
    subject: 'Chemistry',
    gradeTrack: 'Class 12',
    keywords: ['coordination', 'periodic', 'ligand', 'hybrid', 'vsepr', 'oxide', 'chromium', 'block', 'inorganic'],
  },
  {
    id: 'math-calculus',
    label: 'Calculus & Differential Equations',
    subject: 'Mathematics',
    gradeTrack: 'Class 12',
    keywords: ['calculus', 'integral', 'derivative', 'limit', 'differential', 'area', 'king', 'continuous'],
  },
  {
    id: 'math-algebra-vectors',
    label: 'Algebra, Matrices & 3D Vectors',
    subject: 'Mathematics',
    gradeTrack: 'JEE/NEET Core',
    keywords: ['matrix', 'determinant', 'vector', 'quadratic', 'complex', 'binomial', 'probability', 'conic', 'sequence'],
  },
];

export interface CurriculumSettings {
  selectedChapterIds: string[]; // Empty array => All chapters enabled by default
  gradePreset: 'all' | 'class-11' | 'class-12' | 'jee-physics-chem';
}

export const CURRICULUM_SETTINGS_STORAGE_KEY = 'prepskm_game_curriculum_settings_v1';

export function createDefaultCurriculumSettings(): CurriculumSettings {
  return {
    selectedChapterIds: [],
    gradePreset: 'all',
  };
}

export function loadCurriculumSettings(): CurriculumSettings {
  try {
    if (typeof window === 'undefined') return createDefaultCurriculumSettings();
    const raw = window.localStorage.getItem(CURRICULUM_SETTINGS_STORAGE_KEY);
    if (!raw) return createDefaultCurriculumSettings();
    const parsed = JSON.parse(raw) as Partial<CurriculumSettings>;
    const validIds = new Set(CURRICULUM_CHAPTERS.map((c) => c.id));
    const cleaned = Array.isArray(parsed.selectedChapterIds)
      ? parsed.selectedChapterIds.filter((id) => typeof id === 'string' && validIds.has(id))
      : [];
    return {
      selectedChapterIds: cleaned,
      gradePreset: parsed.gradePreset ?? 'all',
    };
  } catch {
    return createDefaultCurriculumSettings();
  }
}

export function saveCurriculumSettings(settings: CurriculumSettings): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(CURRICULUM_SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
}

export function getPresetChapterIds(preset: CurriculumSettings['gradePreset']): string[] {
  if (preset === 'all') return [];
  if (preset === 'class-11') {
    return CURRICULUM_CHAPTERS.filter((c) => c.gradeTrack === 'Class 11').map((c) => c.id);
  }
  if (preset === 'class-12') {
    return CURRICULUM_CHAPTERS.filter((c) => c.gradeTrack === 'Class 12').map((c) => c.id);
  }
  return CURRICULUM_CHAPTERS.filter(
    (c) => c.subject === 'Physics' || c.subject === 'Chemistry'
  ).map((c) => c.id);
}

/**
 * Filters any array of questions/formulas by selected chapter IDs.
 * Strictly defaults to returning ALL items when selectedChapterIds is empty
 * or when no strict keyword match exists (never dead-ends the player).
 */
export function filterByCurriculumChapters<
  T extends { chapterId?: string; subject?: string; subjectName?: string; text?: string; questionText?: string; prompt?: string; topic?: string }
>(items: T[], selectedChapterIds: string[]): T[] {
  if (!selectedChapterIds || selectedChapterIds.length === 0) {
    return items;
  }

  const chosenSpecs = CURRICULUM_CHAPTERS.filter((c) => selectedChapterIds.includes(c.id));
  if (chosenSpecs.length === 0) return items;

  const chosenSubjects = new Set(chosenSpecs.map((c) => c.subject.toLowerCase()));
  const chosenKeywords = chosenSpecs.flatMap((c) => c.keywords);
  const chosenIds = new Set(selectedChapterIds);

  const exactMatches = items.filter((item) => {
    if (item.chapterId && chosenIds.has(item.chapterId)) return true;
    const haystack = [item.topic, item.text, item.questionText, item.prompt]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return chosenKeywords.some((kw) => haystack.includes(kw));
  });

  if (exactMatches.length > 0) return exactMatches;

  const subjectMatches = items.filter((item) => {
    const subj = (item.subject ?? item.subjectName ?? '').toLowerCase();
    return chosenSubjects.has(subj);
  });

  return subjectMatches.length > 0 ? subjectMatches : items;
}
