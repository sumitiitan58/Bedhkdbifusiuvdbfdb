import { expandWithDropperMirror } from './cohortSync';
import { stripChapterNumberPrefix } from './seoHelpers';
import type { ChapterRecord, StudentCohortId, SubjectRecord } from '../types';

export type BulkResourceCategory =
  | 'Notes'
  | 'Mindmaps'
  | 'DPPs'
  | 'Formula Sheets'
  | 'Short Notes'
  | 'Mind Maps'
  | 'Chapter PYQs'
  | 'Chapter DPPs';

export type BulkExamTarget = 'JEE' | 'NEET' | 'JEE+NEET' | 'CBSE' | 'BSEB' | 'UNKNOWN';
export type BulkClassLevel = '9' | '10' | '11' | '12' | 'Dropper' | 'Auto';
export type ClassificationConfidence = 'high' | 'medium' | 'review';

export interface ClassifiedPdfPlan {
  id: string;
  serialCode?: string;
  file: File;
  fileName: string;
  cleanTitle: string;
  examTarget: BulkExamTarget;
  classLevel: BulkClassLevel;
  subjectId: string;
  chapterId: string;
  resourceType: BulkResourceCategory;
  cohorts: StudentCohortId[];
  mirroredLabels: string[];
  confidence: ClassificationConfidence;
  reason: string;
  classifiedBy: 'ai' | 'local';
  selected: boolean;
  status: 'ready' | 'uploading' | 'published' | 'error';
  errorMessage?: string;
  preUploadedAssetUrl?: string;
  preUploadedAssetId?: string;
  preUploadedSizeBytes?: number;
  preUploadedPageCount?: number;
  workerJobId?: string;
}

export interface AiPdfClassificationRow {
  fileName: string;
  cleanTitle: string;
  examTarget: BulkExamTarget;
  classLevel: BulkClassLevel;
  subjectId: string;
  chapterId: string;
  resourceType: BulkResourceCategory;
  confidence: ClassificationConfidence;
  reason: string;
}

const CHAPTER_ALIASES: Record<string, string[]> = {
  ktg: ['kinetic theory', 'gases'],
  shm: ['simple harmonic motion', 'oscillations'],
  emi: ['electromagnetic induction'],
  ac: ['alternating current'],
  emw: ['electromagnetic waves'],
  goc: ['general organic chemistry', 'basic principles of organic', 'isomerism'],
  poc: ['purification', 'characterisation of organic'],
  pnc: ['permutations', 'combinations'],
  aod: ['application of derivatives'],
  mod: ['method of differentiation'],
  auc: ['area under curves'],
  itf: ['inverse trigonometric'],
  nlm: ['laws of motion', 'friction'],
  wep: ['work energy', 'power'],
  com: ['centre of mass', 'center of mass', 'collisions'],
  '1d': ['motion in a straight line', 'kinematics'],
  '2d': ['motion in a plane', 'projectile'],
  '3d': ['three dimensional geometry'],
  mot: ['chemical bonding', 'molecular structure'],
  vsepr: ['chemical bonding'],
  mole: ['basic concepts of chemistry', 'mole concept'],
  coord: ['coordination compounds', 'co ordination compounds'],
  thermo: ['thermodynamics'],
  electro: ['electrostatics', 'electrochemistry'],
  rotational: ['rotational motion', 'system of particles'],
  semiconductor: ['semiconductor electronics'],
  biomolecule: ['biomolecules'],
  hydrocarbon: ['hydrocarbons'],
  aldehyde: ['aldehydes', 'ketones', 'carboxylic'],
  alcohol: ['alcohols', 'phenols', 'ethers'],
  haloalkane: ['haloalkanes', 'haloarenes'],
  amine: ['amines'],
  metallurgy: ['isolation of metals', 'metallurgy'],
  salt: ['practical chemistry', 'salt analysis'],
  capacitance: ['capacitance'],
  circular: ['circular motion'],
  experimental: ['experimental skills'],
  logarithm: ['basic mathematics', 'logarithms'],
  iupac: ['basic principles of organic', 'iupac'],
  isomerism: ['basic principles of organic', 'isomerism'],
};

const STOP_WORDS = new Set([
  'pdf',
  'jee',
  'main',
  'mains',
  'adv',
  'advanced',
  'neet',
  'ug',
  'cbse',
  'bseb',
  'board',
  'class',
  '11',
  '12',
  '11th',
  '12th',
  'dropper',
  'formula',
  'formulas',
  'sheet',
  'sheets',
  'note',
  'notes',
  'short',
  'concise',
  'revision',
  'mind',
  'map',
  'maps',
  'pyq',
  'pyqs',
  'previous',
  'year',
  'years',
  'dpp',
  'dpps',
  'practice',
  'prepskm',
  'in',
  'of',
  'and',
  'the',
  'for',
  'with',
  'chapter',
  'ch',
  'part',
  'final',
  'master',
  'physics',
  'phy',
  'chemistry',
  'chem',
  'mathematics',
  'maths',
  'math',
  'biology',
  'bio',
  'botany',
  'zoology',
  '2024',
  '2025',
  '2026',
  '2027',
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/\.[^/.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

export function cleanPdfTitleFromFilename(fileName: string, resourceType: BulkResourceCategory): string {
  const base = fileName
    .replace(/\.[^/.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b[a-f0-9]{8}\b/gi, '') // strip trailing upload hash if present
    .replace(/\bprepskm\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!base) return `Study Material — ${resourceType}`;
  return base
    .split(' ')
    .map((w) => {
      if (/^(jee|neet|cbse|bseb|dpp|pyq|pyqs|ktg|shm|emi|ac|goc|poc|dna|rna|1d|2d|3d)$/i.test(w)) {
        return w.toUpperCase();
      }
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(' ');
}

export function detectResourceCategory(fileName: string): {
  category: BulkResourceCategory;
  explicit: boolean;
} {
  const lower = fileName.toLowerCase();
  if (/(mind[\s_-]?map|mindmaps?|concept[\s_-]?map|flowchart)/i.test(lower)) {
    return { category: 'Mindmaps', explicit: true };
  }
  if (/(dpp|dpps|daily[\s_-]?practice|worksheet|assignment|problem[\s_-]?sheet)/i.test(lower)) {
    return { category: 'DPPs', explicit: true };
  }
  if (/(formula|formulas|cheat[\s_-]?sheet|\bfs\b|equation[\s_-]?sheet)/i.test(lower)) {
    return { category: 'Formula Sheets', explicit: true };
  }
  if (/(pyq|previous[\s_-]?year|past[\s_-]?year)/i.test(lower)) {
    return { category: 'Chapter PYQs', explicit: true };
  }
  if (/(note|notes|concise|short[\s_-]?note|revision|summary|handbook|ncert)/i.test(lower)) {
    return { category: 'Notes', explicit: true };
  }
  return { category: 'Notes', explicit: false };
}

export function detectExamTargetFromName(fileName: string): BulkExamTarget {
  const lower = fileName.toLowerCase();
  const hasJee = /(^|[^a-z])(jee|iit|pcm)([^a-z]|$)/i.test(lower);
  const hasNeet = /(^|[^a-z])(neet|aiims|pcb|botany|zoology|biology|bio)([^a-z]|$)/i.test(lower);
  const hasCbse = /(^|[^a-z])cbse([^a-z]|$)/i.test(lower);
  const hasBseb = /(^|[^a-z])(bseb|bihar[\s_-]?board)([^a-z]|$)/i.test(lower);

  if (hasJee && hasNeet) return 'JEE+NEET';
  if (hasJee) return 'JEE';
  if (hasNeet) return 'NEET';
  if (hasBseb) return 'BSEB';
  if (hasCbse) return 'CBSE';

  // Mathematics files are strictly JEE
  if (/(^|[^a-z])(math|maths|mathematics|calculus|parabola|hyperbola|ellipse|matrices|determinants|binomial|trigonometr)([^a-z]|$)/i.test(lower)) {
    return 'JEE';
  }
  return 'UNKNOWN';
}

export function detectClassLevelFromName(fileName: string): BulkClassLevel {
  const lower = fileName.toLowerCase();
  if (/(dropper|repeater|13th)/i.test(lower)) return 'Dropper';
  if (/(class[\s_-]?9\b|9th|ix\b)/i.test(lower)) return '9';
  if (/(class[\s_-]?10\b|10th|\bx\b)/i.test(lower)) return '10';
  if (/(class[\s_-]?11|11th|[^0-9]11[^0-9]|^11[\s_-])/i.test(lower)) return '11';
  if (/(class[\s_-]?12|12th|[^0-9]12[^0-9]|^12[\s_-])/i.test(lower)) return '12';
  return 'Auto';
}

export function resolveCohortsForBulkTarget(params: {
  examTarget: BulkExamTarget;
  classLevel: BulkClassLevel;
  chapter?: ChapterRecord;
}): { cohorts: StudentCohortId[]; mirroredLabels: string[] } {
  const { examTarget, classLevel, chapter } = params;
  const chCohorts = chapter?.cohorts ?? [];

  if (classLevel === '9') {
    return { cohorts: ['class-9'], mirroredLabels: [] };
  }
  if (classLevel === '10') {
    return { cohorts: ['class-10'], mirroredLabels: [] };
  }

  const isCh9 = chCohorts.includes('class-9') && !chCohorts.some((c) => c.includes('11') || c.includes('12'));
  const isCh10 = chCohorts.includes('class-10') && !chCohorts.some((c) => c.includes('11') || c.includes('12'));
  if (classLevel === 'Auto' && isCh9) {
    return { cohorts: ['class-9'], mirroredLabels: [] };
  }
  if (classLevel === 'Auto' && isCh10) {
    return { cohorts: ['class-10'], mirroredLabels: [] };
  }

  const isCh11 = chCohorts.some((c) => c.includes('11'));
  const isCh12 = chCohorts.some((c) => c.includes('12'));

  const resolvedClass: '11' | '12' | 'both' =
    classLevel === '11'
      ? '11'
      : classLevel === '12'
        ? '12'
        : classLevel === 'Dropper'
          ? isCh11 && !isCh12
            ? '11'
            : isCh12 && !isCh11
              ? '12'
              : 'both'
          : isCh11 && !isCh12
            ? '11'
            : isCh12 && !isCh11
              ? '12'
              : '12';

  const base: StudentCohortId[] = [];

  const addExamCohorts = (prefix: 'jee' | 'neet' | 'board' | 'bseb') => {
    if (prefix === 'jee' || prefix === 'neet') {
      if (classLevel === 'Dropper') {
        base.push(`${prefix}-dropper`);
        if (resolvedClass === '11' || resolvedClass === 'both') base.push(`class-11-${prefix}`);
        if (resolvedClass === '12' || resolvedClass === 'both') base.push(`class-12-${prefix}`);
      } else if (resolvedClass === '11') {
        base.push(`class-11-${prefix}`);
      } else if (resolvedClass === '12') {
        base.push(`class-12-${prefix}`);
      } else {
        base.push(`class-11-${prefix}`, `class-12-${prefix}`);
      }
    } else {
      if (resolvedClass === '11') base.push(`class-11-${prefix}`);
      else if (resolvedClass === '12') base.push(`class-12-${prefix}`);
      else base.push(`class-11-${prefix}`, `class-12-${prefix}`);
    }
  };

  if (examTarget === 'JEE') {
    addExamCohorts('jee');
  } else if (examTarget === 'NEET') {
    addExamCohorts('neet');
  } else if (examTarget === 'JEE+NEET') {
    addExamCohorts('jee');
    addExamCohorts('neet');
  } else if (examTarget === 'CBSE') {
    addExamCohorts('board');
  } else if (examTarget === 'BSEB') {
    addExamCohorts('bseb');
  } else if (chCohorts.length > 0) {
    base.push(...chCohorts);
  } else {
    base.push('class-12-jee');
  }

  return expandWithDropperMirror(base, chCohorts);
}

function detectExplicitSubjectId(
  fileName: string,
  subjects: SubjectRecord[]
): string | null {
  const lower = fileName.toLowerCase();
  const findByName = (keyword: string) =>
    subjects.find((s) => s.name.toLowerCase().includes(keyword))?.id ?? null;

  if (/(^|[^a-z])(physics|phy)([^a-z]|$)/i.test(lower)) return findByName('phys');
  if (/(^|[^a-z])(chemistry|chem|organic|inorganic)([^a-z]|$)/i.test(lower)) return findByName('chem');
  if (/(^|[^a-z])(mathematics|maths|math)([^a-z]|$)/i.test(lower)) return findByName('math');
  if (/(^|[^a-z])(biology|bio|botany|zoology)([^a-z]|$)/i.test(lower)) return findByName('bio');
  return null;
}

function scoreChapterMatch(
  meaningfulTokens: string[],
  normalizedQuery: string,
  chapter: ChapterRecord
): number {
  const cleanChap = stripChapterNumberPrefix(chapter.name).toLowerCase();
  const chapTokens = tokenize(cleanChap).filter((t) => !STOP_WORDS.has(t) && t.length > 1);
  if (chapTokens.length === 0 || meaningfulTokens.length === 0) return 0;

  let score = 0;

  // Direct substring match
  if (normalizedQuery.includes(cleanChap) && cleanChap.length >= 4) {
    score += 1.0;
  } else if (cleanChap.includes(normalizedQuery) && normalizedQuery.length >= 4) {
    score += 0.85;
  }

  // Alias boost
  for (const tok of meaningfulTokens) {
    const aliases = CHAPTER_ALIASES[tok];
    if (aliases && aliases.some((a) => cleanChap.includes(a))) {
      score += 0.72;
    }
  }

  // Token overlap (Jaccard-weighted toward query coverage)
  let matched = 0;
  for (const qt of meaningfulTokens) {
    if (
      chapTokens.some(
        (ct) => ct === qt || (qt.length >= 4 && (ct.startsWith(qt) || qt.startsWith(ct)))
      )
    ) {
      matched += 1;
    }
  }
  const queryCoverage = matched / meaningfulTokens.length;
  const chapCoverage = matched / chapTokens.length;
  score += queryCoverage * 0.65 + chapCoverage * 0.45;

  return score;
}

/**
 * High-speed deterministic filename classifier that parses JEE/NEET/Board track,
 * resource category (Formula Sheets, Short Notes, Mind Maps, PYQs, DPPs),
 * Subject, and closest matching Chapter — flagging ambiguous files for review.
 */
export function classifyPdfLocally(params: {
  file: File;
  subjects: SubjectRecord[];
  chapters: ChapterRecord[];
}): ClassifiedPdfPlan {
  const { file, subjects, chapters } = params;
  const fileName = file.name;
  const { category: resourceType, explicit: hasExplicitCategory } = detectResourceCategory(fileName);
  let examTarget = detectExamTargetFromName(fileName);
  const classLevel = detectClassLevelFromName(fileName);
  const explicitSubjectId = detectExplicitSubjectId(fileName, subjects);

  const rawTokens = tokenize(fileName);
  const meaningfulTokens = rawTokens.filter(
    (t) => !STOP_WORDS.has(t) && (t.length >= 2 || t === 's' || t === 'p' || t === 'd' || t === 'f')
  );
  const normalizedQuery = meaningfulTokens.join(' ');

  // Filter candidate chapters by explicit subject & stream if known
  const candidateChapters = chapters.filter((ch) => {
    if (ch.id.includes('-master')) return false;
    if (explicitSubjectId && ch.subjectId !== explicitSubjectId) return false;
    if (examTarget === 'JEE' && ch.subjectId === 'subj-biology') return false;
    if (examTarget === 'NEET' && ch.subjectId === 'subj-mathematics') return false;
    return true;
  });

  const pool = candidateChapters.length > 0 ? candidateChapters : chapters;

  let bestChapter: ChapterRecord | undefined;
  let bestScore = 0;
  for (const ch of pool) {
    const sc = scoreChapterMatch(meaningfulTokens, normalizedQuery, ch);
    if (sc > bestScore) {
      bestScore = sc;
      bestChapter = ch;
    }
  }

  const matchedChapter = bestScore >= 0.42 ? bestChapter : undefined;
  const resolvedSubjectId =
    matchedChapter?.subjectId ?? explicitSubjectId ?? subjects[0]?.id ?? 'subj-physics';

  // Infer exam track from subject if Biology or Mathematics
  if (examTarget === 'UNKNOWN') {
    if (resolvedSubjectId === 'subj-mathematics') examTarget = 'JEE';
    else if (resolvedSubjectId === 'subj-biology') examTarget = 'NEET';
  }

  const fallbackChapter =
    matchedChapter ??
    chapters.find((c) => c.subjectId === resolvedSubjectId) ??
    chapters[0];

  const { cohorts, mirroredLabels } = resolveCohortsForBulkTarget({
    examTarget,
    classLevel,
    chapter: fallbackChapter,
  });

  const confidence: ClassificationConfidence =
    matchedChapter && bestScore >= 0.78 && examTarget !== 'UNKNOWN'
      ? 'high'
      : matchedChapter && bestScore >= 0.5
        ? 'medium'
        : 'review';

  const reasonParts: string[] = [];
  if (examTarget === 'UNKNOWN') {
    reasonParts.push('No JEE/NEET/Board tag in filename — verify exam track');
  } else {
    reasonParts.push(`Track: ${examTarget}`);
  }
  if (matchedChapter) {
    reasonParts.push(`Matched "${stripChapterNumberPrefix(matchedChapter.name)}"`);
  } else {
    reasonParts.push('Chapter name unclear — please select chapter');
  }
  if (!hasExplicitCategory) {
    reasonParts.push('Defaulted to Notes');
  }

  return {
    id: `bulk-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    file,
    fileName,
    cleanTitle: cleanPdfTitleFromFilename(fileName, resourceType),
    examTarget,
    classLevel,
    subjectId: resolvedSubjectId,
    chapterId: fallbackChapter?.id ?? '',
    resourceType,
    cohorts,
    mirroredLabels,
    confidence,
    reason: reasonParts.join(' · '),
    classifiedBy: 'local',
    selected: confidence !== 'review',
    status: 'ready',
  };
}
