import type {
  ChapterRecord,
  ClassGroupRecord,
  MockTestRecord,
  SectionRecord,
  StudyMaterialRecord,
  SubjectRecord,
  TestQuestionRecord,
} from '../types';
import {
  enforceLatestOnlyJeeMaterials,
  JEE_2027_PCM_CHAPTERS,
  JEE_COHORT_IDS,
} from '../data/jee2027PcmSyllabus';
import {
  CONCISE_NOTES_SECTION,
  RETIRED_CONCISE_CHAPTER_IDS,
} from '../data/jeeConciseNotesCatalog';
import {
  FORMULA_SHEETS_SECTION,
} from '../data/pcmbFormulaSheetsCatalog';
import {
  ALL_MASTER_2026_27_NON_JEE_CHAPTERS,
  CBSE_BOARD_COHORT_IDS,
  MASTER_2026_27_SUBJECTS,
  NEET_COHORT_IDS,
} from '../data/masterCurriculum2026_27';
import { ensureUniqueSerialCodes } from './pdfSerialNumber';
import {
  FULL_MOCK_TEST_1_QUESTIONS,
  FULL_MOCK_TEST_1_RECORD,
} from '../data/fullMockTest1Catalog';
import {
  ADDITIONAL_FULL_MOCK_QUESTIONS,
  ADDITIONAL_FULL_MOCK_TESTS,
} from '../data/fullMockTestsCatalog';
import {
  NEET_FULL_MOCK_QUESTIONS,
  NEET_FULL_MOCK_TESTS,
} from '../data/neetMockTestsCatalog';
import {
  DPP_UNITS_DIMENSIONS_75_QUESTIONS,
  DPP_UNITS_DIMENSIONS_75_RECORD,
} from '../data/dppUnitsDimensionsCatalog';
import {
  CLASS_11_PHYSICS_DPP_QUESTIONS,
  CLASS_11_PHYSICS_DPP_TESTS,
} from '../data/class11PhysicsDppCatalog';
import { STARTER_CLASS_GROUPS } from '../services/platformRegistry';
import { cohortMatchesWithDropperSync } from './cohortSync';

function normalizeName(str: string): string {
  return str.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ');
}

function ensureCohorts(existing: string[], required: string[]): string[] {
  const set = new Set(existing);
  for (const r of required) set.add(r);
  return Array.from(set);
}

/**
 * Ensures Class 11/12 JEE & NEET plus JEE/NEET Droppers always exist alongside
 * any custom Class Groups created by the Admin in Firestore.
 */
export function mergeClassGroups(
  fsClassGroups: ClassGroupRecord[],
  starterGroups: ClassGroupRecord[] = STARTER_CLASS_GROUPS
): ClassGroupRecord[] {
  const isRetiredGlobalGroup = (g: ClassGroupRecord) =>
    g.id === 'grp-global' || normalizeName(g.name) === 'global exams';

  const cleanStarter = starterGroups.filter((g) => !isRetiredGlobalGroup(g));
  const cleanFs = fsClassGroups.filter((g) => !isRetiredGlobalGroup(g));

  if (cleanFs.length === 0) return cleanStarter;

  const byId = new Map<string, ClassGroupRecord>();
  const existingSubIds = new Set<string>();

  for (const g of cleanFs) {
    byId.set(g.id, { ...g, subClasses: [...g.subClasses] });
    for (const sc of g.subClasses) existingSubIds.add(sc.id);
  }

  // Ensure core JEE & NEET cohorts exist if missing from Firestore
  const requiredSubIds = new Set([
    'class-11-jee',
    'class-12-jee',
    'jee-dropper',
    'class-11-neet',
    'class-12-neet',
    'neet-dropper',
  ]);
  for (const sg of cleanStarter) {
    const missingRequired = sg.subClasses.filter(
      (sc) => requiredSubIds.has(sc.id) && !existingSubIds.has(sc.id)
    );
    if (missingRequired.length === 0) continue;

    const existingGroup =
      byId.get(sg.id) ??
      Array.from(byId.values()).find((g) => normalizeName(g.name) === normalizeName(sg.name));

    if (existingGroup) {
      existingGroup.subClasses = [...existingGroup.subClasses, ...missingRequired];
    } else {
      byId.set(sg.id, { ...sg, subClasses: [...sg.subClasses] });
    }
    for (const sc of missingRequired) existingSubIds.add(sc.id);
  }

  return Array.from(byId.values()).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
}

const LEGACY_SEEDED_MATERIAL_IDS = new Set([
  'mat-phy-electro-notes',
  'mat-phy-electro-video',
  'mat-phy-kinematics-formula',
  'mat-chem-bonding-video',
  'mat-bio-genetics-ncert',
  'mat-eng-board-section-b-solutions',
]);

const LEGACY_STARTER_CHAPTER_IDS = new Set([
  'chap-phy-electrostatics',
  'chap-phy-rotational',
  'chap-phy-motion',
  'chap-chem-bonding',
  'chap-chem-kinetics',
  'chap-math-calculus',
  'chap-math-quadratic',
  'chap-bio-genetics',
  'chap-eng-board-section-b',
]);

const RETIRED_FORMULA_CHAPTER_IDS = new Set([
  'chap-fs-math-11-master',
  'chap-fs-math-12-master',
]);

const CLEAN_SLATE_PDF_CUTOFF_ISO = '2026-12-10T05:30:00.000Z';

function isLegacySeededPdf(m: StudyMaterialRecord): boolean {
  if (LEGACY_SEEDED_MATERIAL_IDS.has(m.id)) return true;
  if (
    m.id.startsWith('mat-concise-') ||
    m.id.startsWith('mat-fs-') ||
    m.id.startsWith('mat-jee-fs-')
  ) {
    return true;
  }
  if (
    typeof m.fileUrl === 'string' &&
    /\/assets\/aistudio\/(?:PREPSKM_|0[1-9]_|1[0-9]_|2[0-9]_|Section_B_-_Descriptive)/i.test(
      m.fileUrl
    )
  ) {
    return true;
  }
  // Purge legacy pre-clean-slate Firebase uploads that predated the 2026-27 Blueprint & serialCode rollout
  if (
    !m.serialCode &&
    typeof m.fileUrl === 'string' &&
    m.fileUrl.includes('gen-lang-client-0125433687') &&
    typeof m.createdAtIso === 'string' &&
    m.createdAtIso < CLEAN_SLATE_PDF_CUTOFF_ISO
  ) {
    return true;
  }
  return false;
}

/**
 * Merges Firestore subjects, sections, chapters, and materials with the authoritative
 * 2026–27 Prepskm Master Curriculum Blueprint (CBSE 9–12, JEE 96-Chapter PCM, NEET 80-Chapter NMC/NTA).
 *
 * Clean-Slate PDF Policy:
 * - Removes all previously seeded/bundled legacy PDFs so only fresh Admin-uploaded PDFs remain.
 * - Guarantees every surviving PDF has a collision-free unique Admin `serialCode`.
 */
export function mergeOfficialJeeCatalog(params: {
  subjects: SubjectRecord[];
  sections: SectionRecord[];
  chapters: ChapterRecord[];
  materials: StudyMaterialRecord[];
}) {
  const mergedSubjects = params.subjects.map((s) => ({ ...s, cohorts: [...s.cohorts] }));
  const subjectIdMap = new Map<string, string>();

  for (const def of MASTER_2026_27_SUBJECTS) {
    const matched =
      mergedSubjects.find((s) => s.id === def.id) ??
      mergedSubjects.find((s) => {
        const norm = normalizeName(s.name);
        return def.aliases.includes(norm) || def.aliases.includes(normalizeName(s.code));
      });

    if (matched) {
      // Strictly synchronize blueprint cohorts while preserving any custom non-blueprint cohorts (e.g. Global/BSEB)
      const blueprintTrackedCohorts = new Set([
        'class-9',
        'class-10',
        'class-11-board',
        'class-12-board',
        'class-11-jee',
        'class-12-jee',
        'jee-dropper',
        'class-11-neet',
        'class-12-neet',
        'neet-dropper',
      ]);
      const customExtraCohorts = matched.cohorts.filter((c) => !blueprintTrackedCohorts.has(c));
      matched.cohorts = ensureCohorts(customExtraCohorts, def.cohorts);
      matched.order = def.order;
      subjectIdMap.set(def.id, matched.id);
    } else {
      const created: SubjectRecord = {
        id: def.id,
        name: def.name,
        code: def.code,
        order: def.order,
        cohorts: [...def.cohorts],
      };
      mergedSubjects.push(created);
      subjectIdMap.set(def.id, def.id);
    }
  }

  mergedSubjects.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  // Merge core 5-section Blueprint section records
  const resolvedAllSubjectIds = MASTER_2026_27_SUBJECTS.map((d) => subjectIdMap.get(d.id) ?? d.id);
  const mergedSections: SectionRecord[] = params.sections.map((s) => ({
    ...s,
    subjectIds: s.subjectIds ? [...s.subjectIds] : undefined,
    chapterIds: s.chapterIds ? [...s.chapterIds] : undefined,
  }));
  const existingNotesSection = mergedSections.find(
    (s) =>
      s.id === CONCISE_NOTES_SECTION.id ||
      normalizeName(s.name) === normalizeName(CONCISE_NOTES_SECTION.name) ||
      normalizeName(s.name) === 'concise notes' ||
      s.slug === CONCISE_NOTES_SECTION.slug ||
      s.slug === 'concise-notes'
  );
  if (existingNotesSection) {
    existingNotesSection.name = CONCISE_NOTES_SECTION.name;
    if (existingNotesSection.scope === 'subjects') {
      existingNotesSection.subjectIds = ensureCohorts(
        existingNotesSection.subjectIds ?? [],
        resolvedAllSubjectIds
      );
    }
  } else {
    mergedSections.unshift({
      ...CONCISE_NOTES_SECTION,
      subjectIds: resolvedAllSubjectIds,
    });
  }

  const existingFormulaSection = mergedSections.find(
    (s) =>
      s.id === FORMULA_SHEETS_SECTION.id ||
      normalizeName(s.name) === normalizeName(FORMULA_SHEETS_SECTION.name) ||
      s.slug === FORMULA_SHEETS_SECTION.slug
  );
  if (existingFormulaSection) {
    if (existingFormulaSection.scope === 'subjects') {
      existingFormulaSection.subjectIds = ensureCohorts(
        existingFormulaSection.subjectIds ?? [],
        resolvedAllSubjectIds
      );
    }
  } else {
    mergedSections.push({
      ...FORMULA_SHEETS_SECTION,
      subjectIds: resolvedAllSubjectIds,
    });
  }
  mergedSections.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  // Clean-Slate PDF Policy: strip ALL legacy/pre-seeded PDFs while preserving freshly uploaded custom Admin PDFs
  const matById = new Map<string, StudyMaterialRecord>();
  const customChapterIdsWithMaterials = new Set<string>();
  for (const m of params.materials) {
    if (isLegacySeededPdf(m)) continue;
    matById.set(m.id, m);
    customChapterIdsWithMaterials.add(m.chapterId);
  }

  const enforcedMaterials = enforceLatestOnlyJeeMaterials(Array.from(matById.values()));
  const mergedMaterials = ensureUniqueSerialCodes(enforcedMaterials);

  // Merge chapters:
  // Strip legacy seeded chapter cohorts from JEE, NEET, and CBSE 9-12 tracks so the authoritative
  // 2026-27 Master Curriculum Blueprint is the single source of truth (preserving any legacy chapter
  // ONLY if a custom admin PDF is still attached to it).
  const chapterById = new Map<string, ChapterRecord>();
  for (const ch of params.chapters) {
    const hasCustomMat = customChapterIdsWithMaterials.has(ch.id);
    if (
      (RETIRED_CONCISE_CHAPTER_IDS.has(ch.id) || RETIRED_FORMULA_CHAPTER_IDS.has(ch.id)) &&
      !hasCustomMat
    ) {
      continue;
    }

    const isLegacySeededChapter =
      ch.id.startsWith('chap-jee-phy-') ||
      ch.id.startsWith('chap-jee-chem-') ||
      ch.id.startsWith('chap-jee-math-') ||
      ch.id.startsWith('chap-jee-bio-') ||
      ch.id.startsWith('chap-fs-') ||
      LEGACY_STARTER_CHAPTER_IDS.has(ch.id);

    if (isLegacySeededChapter && !hasCustomMat) {
      const remainingCohorts = ch.cohorts.filter(
        (c) => !JEE_COHORT_IDS.has(c) && !NEET_COHORT_IDS.has(c) && !CBSE_BOARD_COHORT_IDS.has(c)
      );
      if (remainingCohorts.length === 0) continue;
      chapterById.set(ch.id, { ...ch, cohorts: remainingCohorts });
      continue;
    }
    chapterById.set(ch.id, { ...ch, cohorts: [...ch.cohorts] });
  }

  // Upsert 2026-27 CBSE Classes 9, 10, 11 Board, 12 Board & NEET 80-Chapter Unified Master Sequence
  for (const bpCh of ALL_MASTER_2026_27_NON_JEE_CHAPTERS) {
    const existing = chapterById.get(bpCh.id);
    const resolvedSubjectId = subjectIdMap.get(bpCh.subjectId) ?? bpCh.subjectId;
    chapterById.set(bpCh.id, {
      ...(existing ?? {}),
      ...bpCh,
      cohorts: existing ? ensureCohorts(existing.cohorts, bpCh.cohorts) : [...bpCh.cohorts],
      subjectId: resolvedSubjectId,
    });
  }

  // Upsert the authoritative 96-chapter JEE 2027 Complete PCM Master Syllabus
  // (Physics: 33 | Chemistry: 33 | Mathematics: 30)
  for (const jeeCh of JEE_2027_PCM_CHAPTERS) {
    const existing = chapterById.get(jeeCh.id);
    const resolvedSubjectId = subjectIdMap.get(jeeCh.subjectId) ?? jeeCh.subjectId;
    chapterById.set(jeeCh.id, {
      ...(existing ?? {}),
      ...jeeCh,
      cohorts: existing ? ensureCohorts(existing.cohorts, jeeCh.cohorts) : [...jeeCh.cohorts],
      subjectId: resolvedSubjectId,
    });
  }

  const mergedChapters = Array.from(chapterById.values()).sort((a, b) => {
    if (a.subjectId !== b.subjectId) return a.subjectId.localeCompare(b.subjectId);
    return (a.order ?? 0) - (b.order ?? 0);
  });

  return {
    subjects: mergedSubjects,
    sections: mergedSections,
    chapters: mergedChapters,
    materials: mergedMaterials,
    subjectIdMap,
  };
}

/**
 * Strict Class / Sub-Class Isolation filters:
 * - A JEE-tagged subject/chapter/material/test is NEVER visible in NEET or Board or another Class.
 * - A NEET-tagged or Custom-Class-tagged upload is ONLY visible to that exact sub-class cohort.
 */
export function filterSubjectsByCohort(
  subjects: SubjectRecord[],
  selectedCohort: string
): SubjectRecord[] {
  if (!selectedCohort || selectedCohort === 'all') return subjects;
  return subjects.filter((s) => Array.isArray(s.cohorts) && s.cohorts.includes(selectedCohort));
}

export function filterChaptersByCohort(
  chapters: ChapterRecord[],
  selectedCohort: string
): ChapterRecord[] {
  if (!selectedCohort || selectedCohort === 'all') return chapters;
  return chapters.filter((ch) => cohortMatchesWithDropperSync(ch.cohorts, selectedCohort));
}

export function filterMaterialsByCohort(
  materials: StudyMaterialRecord[],
  selectedCohort: string
): StudyMaterialRecord[] {
  if (!selectedCohort || selectedCohort === 'all') return materials;
  return materials.filter((m) => cohortMatchesWithDropperSync(m.cohorts, selectedCohort));
}

export function getTestCohortIds(
  test: Pick<MockTestRecord, 'cohortId' | 'cohortIds'>
): string[] {
  const seen = new Set<string>();
  if (test.cohortId) seen.add(test.cohortId);
  if (Array.isArray(test.cohortIds)) {
    for (const id of test.cohortIds) {
      if (id) seen.add(id);
    }
  }
  return Array.from(seen);
}

export function testMatchesCohort(
  test: Pick<MockTestRecord, 'cohortId' | 'cohortIds'>,
  selectedCohort: string
): boolean {
  if (!selectedCohort || selectedCohort === 'all') return true;
  return cohortMatchesWithDropperSync(getTestCohortIds(test), selectedCohort);
}

export function filterTestsByCohort(
  tests: MockTestRecord[],
  selectedCohort: string
): MockTestRecord[] {
  if (!selectedCohort || selectedCohort === 'all') return tests;
  return tests.filter((t) => testMatchesCohort(t, selectedCohort));
}

/**
 * Non-destructively merges Firestore/cached mock tests & questions with:
 * - Official built-in full-syllabus JEE & NEET cropped mock tests
 * - Official built-in chapter DPPs (including the 75Q Units & Dimensions JEE Physics DPP)
 * - Any newly added starter DPPs from starterCatalog.ts (destination === 'dpp')
 *
 * Existing Firestore/admin-edited tests and user progress are never overwritten or wiped.
 */
export function mergeOfficialMockTests(params: {
  mockTests: MockTestRecord[];
  questions: TestQuestionRecord[];
  starterTests?: MockTestRecord[];
  starterQuestions?: TestQuestionRecord[];
  subjectIdMap?: Map<string, string>;
}): {
  mockTests: MockTestRecord[];
  questions: TestQuestionRecord[];
} {
  const starterDpps = (params.starterTests ?? []).filter((t) => t.destination === 'dpp');
  const starterDppIds = new Set(starterDpps.map((t) => t.id));
  const starterDppQuestions = (params.starterQuestions ?? []).filter((q) =>
    starterDppIds.has(q.testId)
  );

  // Deduplicate candidate official + starter DPP records while preserving deterministic order
  const candidateTests: MockTestRecord[] = [];
  const seenCandidateTestIds = new Set<string>();
  const rawCandidateTests: MockTestRecord[] = [
    FULL_MOCK_TEST_1_RECORD,
    ...ADDITIONAL_FULL_MOCK_TESTS,
    ...NEET_FULL_MOCK_TESTS,
    DPP_UNITS_DIMENSIONS_75_RECORD,
    ...CLASS_11_PHYSICS_DPP_TESTS,
    ...starterDpps,
  ];
  for (const t of rawCandidateTests) {
    if (!seenCandidateTestIds.has(t.id)) {
      seenCandidateTestIds.add(t.id);
      candidateTests.push(t);
    }
  }

  const candidateQuestions: TestQuestionRecord[] = [];
  const seenCandidateQIds = new Set<string>();
  const rawCandidateQuestions: TestQuestionRecord[] = [
    ...FULL_MOCK_TEST_1_QUESTIONS,
    ...ADDITIONAL_FULL_MOCK_QUESTIONS,
    ...NEET_FULL_MOCK_QUESTIONS,
    ...DPP_UNITS_DIMENSIONS_75_QUESTIONS,
    ...CLASS_11_PHYSICS_DPP_QUESTIONS,
    ...starterDppQuestions,
  ];
  for (const q of rawCandidateQuestions) {
    if (!seenCandidateQIds.has(q.id)) {
      seenCandidateQIds.add(q.id);
      candidateQuestions.push(q);
    }
  }

  const remapSubjectId = (test: MockTestRecord): MockTestRecord => {
    if (!test.subjectId || !params.subjectIdMap) return test;
    const mapped = params.subjectIdMap.get(test.subjectId);
    return mapped && mapped !== test.subjectId ? { ...test, subjectId: mapped } : test;
  };

  const existingTestIds = new Set(params.mockTests.map((t) => t.id));
  const missingOfficialTests = candidateTests
    .filter((t) => !existingTestIds.has(t.id))
    .map(remapSubjectId);
  const mergedTests = [...missingOfficialTests, ...params.mockTests];

  const missingTestIdSet = new Set(missingOfficialTests.map((t) => t.id));
  const existingQuestionIds = new Set(params.questions.map((q) => q.id));
  const testIdsWithQuestions = new Set(params.questions.map((q) => q.testId));

  const missingOfficialQuestions = candidateQuestions.filter(
    (q) =>
      !existingQuestionIds.has(q.id) &&
      (missingTestIdSet.has(q.testId) || !testIdsWithQuestions.has(q.testId))
  );
  const mergedQuestions = [...missingOfficialQuestions, ...params.questions];

  return {
    mockTests: mergedTests,
    questions: mergedQuestions,
  };
}
