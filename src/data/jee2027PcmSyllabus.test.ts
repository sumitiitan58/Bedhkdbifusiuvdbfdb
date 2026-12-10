import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyJeeMaterialPolicyCategory,
  enforceLatestOnlyJeeMaterials,
  getChapterDisplayBadge,
  JEE_2027_BATCH_GUIDELINES,
  JEE_2027_PCM_CHAPTERS,
  JEE_2027_PCM_COUNTS,
  JEE_2027_PCM_KEY_NOTES,
  JEE_2027_PCM_SYLLABUS_ENTRIES,
  isJeeCohort,
} from './jee2027PcmSyllabus';
import {
  filterChaptersByCohort,
  filterMaterialsByCohort,
  mergeOfficialJeeCatalog,
} from '../utils/catalogMerge';
import { STARTER_MATERIALS } from '../services/starterCatalog';
import type { ChapterRecord, StudyMaterialRecord } from '../types';

test('JEE 2027 Complete PCM Master Syllabus has exact 96 chapters (33 Phy | 33 Chem | 30 Math) and 3 Key Notes', () => {
  assert.equal(JEE_2027_PCM_SYLLABUS_ENTRIES.length, 96);
  assert.equal(JEE_2027_PCM_CHAPTERS.length, 96);
  assert.deepEqual(JEE_2027_PCM_COUNTS, {
    total: 96,
    physics: 33,
    chemistry: 33,
    mathematics: 30,
  });

  const phy = JEE_2027_PCM_CHAPTERS.filter((c) => c.subjectId === 'subj-physics');
  const chem = JEE_2027_PCM_CHAPTERS.filter((c) => c.subjectId === 'subj-chemistry');
  const math = JEE_2027_PCM_CHAPTERS.filter((c) => c.subjectId === 'subj-mathematics');
  assert.equal(phy.length, 33);
  assert.equal(chem.length, 33);
  assert.equal(math.length, 30);

  // Verify strictly sequential #1..#96 with unique IDs
  const seenIds = new Set<string>();
  JEE_2027_PCM_SYLLABUS_ENTRIES.forEach((entry, idx) => {
    assert.equal(entry.syllabusNumber, idx + 1, `Expected syllabusNumber ${idx + 1} for ${entry.id}`);
    assert.equal(seenIds.has(entry.id), false, `Duplicate chapter ID: ${entry.id}`);
    seenIds.add(entry.id);
    assert.ok(entry.topicsSummary.trim().length > 0, `Empty topicsSummary for ${entry.id}`);
  });

  // Verify exact boundary & signature chapters
  assert.equal(JEE_2027_PCM_SYLLABUS_ENTRIES[0].chapterName, 'Basic Maths & Vectors');
  assert.equal(JEE_2027_PCM_SYLLABUS_ENTRIES[32].chapterName, 'Experimental Skills');
  assert.equal(JEE_2027_PCM_SYLLABUS_ENTRIES[32].classLabel, '11th & 12th');
  assert.equal(
    JEE_2027_PCM_SYLLABUS_ENTRIES[33].chapterName,
    'Some Basic Concepts of Chemistry (Mole Concept)'
  );
  assert.equal(JEE_2027_PCM_SYLLABUS_ENTRIES[65].chapterName, 'Chemistry in Everyday Life');
  assert.equal(JEE_2027_PCM_SYLLABUS_ENTRIES[66].chapterName, 'Basic Mathematics & Logarithms');
  assert.equal(JEE_2027_PCM_SYLLABUS_ENTRIES[66].examScope, 'Foundation + Adv');
  assert.equal(JEE_2027_PCM_SYLLABUS_ENTRIES[95].chapterName, 'Probability');

  // Verify Solution of Triangles (SOT) is NOT in the 96-chapter syllabus
  assert.equal(
    JEE_2027_PCM_SYLLABUS_ENTRIES.some((e) => /solution of triangles/i.test(e.chapterName)),
    false
  );

  // Verify all 3 exact Key Notes
  assert.equal(JEE_2027_PCM_KEY_NOTES.length, 3);
  assert.deepEqual(
    JEE_2027_PCM_KEY_NOTES.map((n) => n.topic),
    ['Chemical Bonding', 'p-Block Elements', 'Solution of Triangles (SOT)']
  );
  assert.ok(JEE_2027_PCM_KEY_NOTES[0].note.includes('Physical Chemistry (Unit 3)'));
  assert.ok(JEE_2027_PCM_KEY_NOTES[1].note.includes('JEE Main 2027 mein reduced hai'));
  assert.ok(JEE_2027_PCM_KEY_NOTES[2].note.includes('current syllabus se hat chuka hai'));

  assert.equal(isJeeCohort('class-11-jee'), true);
  assert.equal(isJeeCohort('class-12-jee'), true);
  assert.equal(isJeeCohort('jee-dropper'), true);
  assert.equal(isJeeCohort('class-11-neet'), false);
});

test('mergeOfficialJeeCatalog exposes exact cohort chapter counts (50/47/96) and purges all seeded JEE PCM notes/formula sheets while preserving custom admin uploads', () => {
  const legacyFirestoreChapters: ChapterRecord[] = [
    {
      id: 'chap-jee-phy-01',
      subjectId: 'subj-physics',
      name: '01. Units, Dimensions & Errors',
      order: 1,
      cohorts: ['class-11-jee', 'jee-dropper', 'class-11-neet', 'neet-dropper'],
      weightageMarks: 8,
      difficulty: 'Easy',
    },
    {
      id: 'chap-jee-math-02',
      subjectId: 'subj-mathematics',
      name: '01. Sets, Relations & Logarithms',
      order: 1,
      cohorts: ['class-11-jee', 'jee-dropper'],
      weightageMarks: 8,
      difficulty: 'Easy',
    },
  ];

  const customAdminPdf: StudyMaterialRecord = {
    id: 'mat-inline-custom-1',
    title: 'Electrostatics — Admin Uploaded Notes PDF',
    subjectId: 'subj-physics',
    chapterId: 'chap-jee27-phy-19',
    sectionName: 'Short Notes',
    resourceType: 'Short Notes',
    mediaType: 'pdf',
    cohorts: ['class-12-jee', 'jee-dropper'],
    fileUrl: 'https://example.com/electrostatics-custom.pdf',
    isPublished: true,
  };

  const legacySeededMaterials: StudyMaterialRecord[] = [
    ...STARTER_MATERIALS,
    {
      id: 'mat-concise-chap-jee-math-02',
      title: 'Legacy Math Concise Notes',
      subjectId: 'subj-mathematics',
      chapterId: 'chap-jee-math-02',
      sectionName: 'Chapter Notes',
      resourceType: 'Short Notes',
      cohorts: ['class-11-jee', 'jee-dropper'],
      fileUrl: '/assets/aistudio/01_Sets_Relations_and_Logarithms_cc1ba92e.pdf',
    },
    {
      id: 'mat-jee-fs-phy-01',
      title: 'Legacy JEE Formula Sheet',
      subjectId: 'subj-physics',
      chapterId: 'chap-jee-phy-01',
      sectionName: 'Formula Sheets',
      resourceType: 'Formula Sheets',
      cohorts: ['class-11-jee', 'jee-dropper'],
      fileUrl: '/assets/aistudio/legacy_jee_fs.pdf',
    },
    {
      id: 'mat-phy-electro-video',
      title: 'Legacy Starter Video With Cached JEE Cohort',
      subjectId: 'subj-physics',
      chapterId: 'chap-phy-electro',
      sectionName: 'Video Lectures',
      resourceType: 'Video Lectures',
      cohorts: ['class-12-jee', 'jee-dropper', 'class-12-neet'],
      fileUrl: 'https://example.com/video.mp4',
    },
    customAdminPdf,
  ];

  const merged = mergeOfficialJeeCatalog({
    subjects: [],
    sections: [],
    chapters: legacyFirestoreChapters,
    materials: legacySeededMaterials,
  });

  // Exact chapter counts per JEE cohort
  const jee11Chapters = filterChaptersByCohort(merged.chapters, 'class-11-jee');
  const jee12Chapters = filterChaptersByCohort(merged.chapters, 'class-12-jee');
  const jeeDropChapters = filterChaptersByCohort(merged.chapters, 'jee-dropper');

  // 11th JEE: 19 Phy (18 + Experimental Skills) + 16 Chem + 15 Math = 50
  assert.equal(jee11Chapters.length, 50);
  assert.equal(jee11Chapters.filter((c) => c.subjectId === 'subj-physics').length, 19);
  assert.equal(jee11Chapters.filter((c) => c.subjectId === 'subj-chemistry').length, 16);
  assert.equal(jee11Chapters.filter((c) => c.subjectId === 'subj-mathematics').length, 15);

  // 12th JEE: 15 Phy (14 + Experimental Skills) + 17 Chem + 15 Math = 47
  assert.equal(jee12Chapters.length, 47);
  assert.equal(jee12Chapters.filter((c) => c.subjectId === 'subj-physics').length, 15);
  assert.equal(jee12Chapters.filter((c) => c.subjectId === 'subj-chemistry').length, 17);
  assert.equal(jee12Chapters.filter((c) => c.subjectId === 'subj-mathematics').length, 15);

  // JEE Dropper: 33 Phy + 33 Chem + 30 Math = 96
  assert.equal(jeeDropChapters.length, 96);
  assert.equal(jeeDropChapters.filter((c) => c.subjectId === 'subj-physics').length, 33);
  assert.equal(jeeDropChapters.filter((c) => c.subjectId === 'subj-chemistry').length, 33);
  assert.equal(jeeDropChapters.filter((c) => c.subjectId === 'subj-mathematics').length, 30);

  // Every chapter visible in JEE cohorts must be an authoritative chap-jee27-* chapter
  for (const ch of jeeDropChapters) {
    assert.ok(ch.id.startsWith('chap-jee27-'), `Unexpected legacy chapter in JEE Dropper: ${ch.id}`);
  }

  // Zero seeded PCM materials remain in JEE cohorts; ONLY the custom admin upload appears
  const jee11Mats = filterMaterialsByCohort(merged.materials, 'class-11-jee');
  const jee12Mats = filterMaterialsByCohort(merged.materials, 'class-12-jee');
  const jeeDropMats = filterMaterialsByCohort(merged.materials, 'jee-dropper');

  assert.equal(jee11Mats.length, 0);
  assert.deepEqual(jee12Mats.map((m) => m.id), ['mat-inline-custom-1']);
  assert.deepEqual(jeeDropMats.map((m) => m.id), ['mat-inline-custom-1']);

  // Without any custom admin upload, all three JEE cohorts start cleanly at 0 materials
  const cleanMerged = mergeOfficialJeeCatalog({
    subjects: [],
    sections: [],
    chapters: [],
    materials: [...STARTER_MATERIALS],
  });
  assert.equal(filterMaterialsByCohort(cleanMerged.materials, 'class-11-jee').length, 0);
  assert.equal(filterMaterialsByCohort(cleanMerged.materials, 'class-12-jee').length, 0);
  assert.equal(filterMaterialsByCohort(cleanMerged.materials, 'jee-dropper').length, 0);
});

test('Batch Organization Guidelines: Class 11th starts from Ch. 1, Class 12th restarts from Ch. 1, and Dropper shows continuous #01–#96 sequence', () => {
  // Class 11th Physics: Ch. 1 Basic Maths & Vectors .. Ch. 18 Waves + Common Experimental Skills
  const phy11 = filterChaptersByCohort(JEE_2027_PCM_CHAPTERS, 'class-11-jee').filter(
    (c) => c.subjectId === 'subj-physics'
  );
  assert.equal(phy11.length, 19);
  assert.equal(getChapterDisplayBadge(phy11[0], 'class-11-jee').primaryBadge, 'Ch. 1');
  assert.ok(phy11[0].name.includes('Basic Maths & Vectors'));
  assert.equal(getChapterDisplayBadge(phy11[17], 'class-11-jee').primaryBadge, 'Ch. 18');
  assert.ok(phy11[17].name.includes('Waves'));
  assert.equal(getChapterDisplayBadge(phy11[18], 'class-11-jee').primaryBadge, 'Common');
  assert.ok(phy11[18].name.includes('Experimental Skills'));

  // Class 12th Physics: RESTARTS from Ch. 1 Electrostatics .. Ch. 14 Semiconductor Electronics + Common Experimental Skills
  const phy12 = filterChaptersByCohort(JEE_2027_PCM_CHAPTERS, 'class-12-jee').filter(
    (c) => c.subjectId === 'subj-physics'
  );
  assert.equal(phy12.length, 15);
  assert.equal(getChapterDisplayBadge(phy12[0], 'class-12-jee').primaryBadge, 'Ch. 1');
  assert.ok(phy12[0].name.includes('Electrostatics'));
  assert.equal(getChapterDisplayBadge(phy12[13], 'class-12-jee').primaryBadge, 'Ch. 14');
  assert.ok(phy12[13].name.includes('Semiconductor Electronics'));
  assert.equal(getChapterDisplayBadge(phy12[14], 'class-12-jee').primaryBadge, 'Common');

  // Class 12th Chemistry: RESTARTS from Ch. 1 Solid State .. Ch. 17 Chemistry in Everyday Life
  const chem12 = filterChaptersByCohort(JEE_2027_PCM_CHAPTERS, 'class-12-jee').filter(
    (c) => c.subjectId === 'subj-chemistry'
  );
  assert.equal(chem12.length, 17);
  assert.equal(getChapterDisplayBadge(chem12[0], 'class-12-jee').primaryBadge, 'Ch. 1');
  assert.ok(chem12[0].name.includes('Solid State'));
  assert.equal(getChapterDisplayBadge(chem12[16], 'class-12-jee').primaryBadge, 'Ch. 17');
  assert.ok(chem12[16].name.includes('Chemistry in Everyday Life'));

  // Class 12th Mathematics: RESTARTS from Ch. 1 Relations and Functions .. Ch. 15 Probability
  const math12 = filterChaptersByCohort(JEE_2027_PCM_CHAPTERS, 'class-12-jee').filter(
    (c) => c.subjectId === 'subj-mathematics'
  );
  assert.equal(math12.length, 15);
  assert.equal(getChapterDisplayBadge(math12[0], 'class-12-jee').primaryBadge, 'Ch. 1');
  assert.ok(math12[0].name.includes('Relations and Functions'));
  assert.equal(getChapterDisplayBadge(math12[14], 'class-12-jee').primaryBadge, 'Ch. 15');
  assert.ok(math12[14].name.includes('Probability'));

  // Dropper Batch: continuous #01..#96 master sequence with Class 11th/12th context
  const dropperAll = filterChaptersByCohort(JEE_2027_PCM_CHAPTERS, 'jee-dropper');
  assert.equal(dropperAll.length, 96);
  const electroDropper = getChapterDisplayBadge(phy12[0], 'jee-dropper');
  assert.equal(electroDropper.primaryBadge, '#19');
  assert.equal(electroDropper.secondaryTag, '12th');
  assert.equal(electroDropper.masterTag, 'Ch. 1');

  assert.equal(JEE_2027_BATCH_GUIDELINES['class-11-jee'].totalChapters, 50);
  assert.equal(JEE_2027_BATCH_GUIDELINES['class-12-jee'].totalChapters, 47);
  assert.equal(JEE_2027_BATCH_GUIDELINES['jee-dropper'].totalChapters, 96);
});

test('Study Material Policy (2026–27 5-Section Blueprint): removes outdated duplicates and non-PDF videos, keeping latest Notes, Formula Sheets, Mindmaps, PYQs, and DPPs per chapter', () => {
  assert.equal(
    classifyJeeMaterialPolicyCategory({
      title: 'Electrostatics Notes 2027',
      sectionName: 'Notes',
      resourceType: 'Notes',
    }),
    'Notes'
  );
  assert.equal(
    classifyJeeMaterialPolicyCategory({
      title: 'Alcohols Phenols and Ethers Mindmap Prepskm',
      sectionName: 'Mindmaps',
      resourceType: 'Mindmaps',
    }),
    'Mindmaps'
  );
  assert.equal(
    classifyJeeMaterialPolicyCategory({
      title: 'Electrostatics DPP 01',
      sectionName: 'DPPs',
      resourceType: 'DPPs',
    }),
    'DPPs'
  );
  assert.equal(
    classifyJeeMaterialPolicyCategory({
      title: 'Electrostatics Formula Sheet',
      sectionName: 'Formula Sheets',
      resourceType: 'Formula Sheets',
    }),
    'Formula Sheets'
  );
  assert.equal(
    classifyJeeMaterialPolicyCategory({
      title: 'Electrostatics PYQs Archive',
      sectionName: 'Previous Year Questions (PYQs)',
      resourceType: 'Previous Year Questions (PYQs)',
    }),
    'PYQs'
  );
  assert.equal(
    classifyJeeMaterialPolicyCategory({
      title: 'Electrostatics Video Lecture',
      sectionName: 'Video Lectures',
      resourceType: 'Video Lectures',
      mediaType: 'video',
    }),
    null
  );

  const sampleMaterials: StudyMaterialRecord[] = [
    {
      id: 'old-notes-2025',
      title: 'Electrostatics Old Notes (2025)',
      subjectId: 'subj-physics',
      chapterId: 'chap-jee27-phy-19',
      sectionName: 'Short Notes',
      resourceType: 'Short Notes',
      cohorts: ['class-12-jee', 'jee-dropper'],
      fileUrl: 'https://example.com/old-notes.pdf',
      createdAtIso: '2025-01-10T10:00:00.000Z',
    },
    {
      id: 'latest-notes-2027',
      title: 'Electrostatics Latest Notes (2027)',
      subjectId: 'subj-physics',
      chapterId: 'chap-jee27-phy-19',
      sectionName: 'Notes',
      resourceType: 'Notes',
      cohorts: ['class-12-jee', 'jee-dropper'],
      fileUrl: 'https://example.com/latest-notes.pdf',
      createdAtIso: '2026-12-01T10:00:00.000Z',
    },
    {
      id: 'old-mindmap',
      title: 'Electrostatics Mindmap v1',
      subjectId: 'subj-physics',
      chapterId: 'chap-jee27-phy-19',
      sectionName: 'Mindmaps',
      resourceType: 'Mindmaps',
      cohorts: ['class-12-jee', 'jee-dropper'],
      fileUrl: 'https://example.com/mm-v1.pdf',
      createdAtIso: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'latest-mindmap',
      title: 'Electrostatics Mindmap v2',
      subjectId: 'subj-physics',
      chapterId: 'chap-jee27-phy-19',
      sectionName: 'Mindmaps',
      resourceType: 'Mindmaps',
      cohorts: ['class-12-jee', 'jee-dropper'],
      fileUrl: 'https://example.com/mm-v2.pdf',
      createdAtIso: '2026-12-05T00:00:00.000Z',
    },
    {
      id: 'old-dpp-1',
      title: 'Electrostatics DPP 1 (Old)',
      subjectId: 'subj-physics',
      chapterId: 'chap-jee27-phy-19',
      sectionName: 'DPPs',
      resourceType: 'DPPs',
      cohorts: ['class-12-jee', 'jee-dropper'],
      fileUrl: 'https://example.com/dpp1-old.pdf',
      createdAtIso: '2026-02-01T00:00:00.000Z',
    },
    {
      id: 'latest-dpp-1',
      title: 'Electrostatics DPP 1 (2027)',
      subjectId: 'subj-physics',
      chapterId: 'chap-jee27-phy-19',
      sectionName: 'DPPs',
      resourceType: 'DPPs',
      cohorts: ['class-12-jee', 'jee-dropper'],
      fileUrl: 'https://example.com/dpp1-new.pdf',
      createdAtIso: '2026-12-02T00:00:00.000Z',
    },
    {
      id: 'latest-dpp-2',
      title: 'Electrostatics DPP 2 (2027)',
      subjectId: 'subj-physics',
      chapterId: 'chap-jee27-phy-19',
      sectionName: 'DPPs',
      resourceType: 'DPPs',
      cohorts: ['class-12-jee', 'jee-dropper'],
      fileUrl: 'https://example.com/dpp2-new.pdf',
      createdAtIso: '2026-12-03T00:00:00.000Z',
    },
    {
      id: 'shared-formula-sheet',
      title: 'Electrostatics Formula Sheet',
      subjectId: 'subj-physics',
      chapterId: 'chap-jee27-phy-19',
      sectionName: 'Formula Sheets',
      resourceType: 'Formula Sheets',
      cohorts: ['class-12-jee', 'class-12-neet'],
      fileUrl: 'https://example.com/fs.pdf',
      createdAtIso: '2026-10-01T00:00:00.000Z',
    },
    {
      id: 'shared-video-lecture',
      title: 'Electrostatics Video Lecture',
      subjectId: 'subj-physics',
      chapterId: 'chap-jee27-phy-19',
      sectionName: 'Video Lectures',
      resourceType: 'Video Lectures',
      mediaType: 'video',
      cohorts: ['class-12-jee', 'class-12-neet'],
      fileUrl: 'https://example.com/video.mp4',
      createdAtIso: '2026-10-02T00:00:00.000Z',
    },
  ];

  const enforced = enforceLatestOnlyJeeMaterials(sampleMaterials);

  // JEE cohorts keep latest Notes, latest Mindmap, latest DPP 1, latest DPP 2, and Formula Sheet (not video)
  const jee12 = filterMaterialsByCohort(enforced, 'class-12-jee').map((m) => m.id);
  assert.deepEqual(jee12, [
    'latest-notes-2027',
    'latest-mindmap',
    'latest-dpp-1',
    'latest-dpp-2',
    'shared-formula-sheet',
  ]);

  // NEET cohort keeps its shared Formula Sheet and Video intact
  const neet12 = filterMaterialsByCohort(enforced, 'class-12-neet').map((m) => m.id);
  assert.deepEqual(neet12, ['shared-formula-sheet', 'shared-video-lecture']);
});


