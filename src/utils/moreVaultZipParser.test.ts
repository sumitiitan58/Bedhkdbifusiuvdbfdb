import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMockTestFromBankQuestions,
  parseMoreVaultZipPlan,
} from './moreVaultZipParser';
import type {
  StoredBankQuestion,
  StoredQuestionBankMeta,
} from './questionBankBundle';

test('parseMoreVaultZipPlan preserves multi-folder nested PDF structure and ignores macOS junk', () => {
  const plan = parseMoreVaultZipPlan([
    { path: '__MACOSX/Physics/._Kinematics.pdf', isDir: false },
    { path: 'Physics/', isDir: true },
    { path: 'Physics/Class 11/', isDir: true },
    { path: 'Physics/Class 11/Kinematics_Notes.pdf', isDir: false },
    { path: 'Physics/Class 12/Electrostatics_Guess_Paper.pdf', isDir: false },
    { path: 'Chemistry/Organic/GOC_Sheet.pdf', isDir: false },
    { path: 'Chemistry/.DS_Store', isDir: false },
    { path: 'EmptyFolder/SubEmpty/', isDir: true },
  ]);

  assert.deepEqual(plan.folderPaths, [
    ['Chemistry'],
    ['EmptyFolder'],
    ['Physics'],
    ['Chemistry', 'Organic'],
    ['EmptyFolder', 'SubEmpty'],
    ['Physics', 'Class 11'],
    ['Physics', 'Class 12'],
  ]);
  assert.equal(plan.pdfItems.length, 3);
  assert.deepEqual(plan.pdfItems[0].folderSegments, ['Physics', 'Class 11']);
  assert.equal(plan.pdfItems[0].cleanTitle, 'Kinematics Notes');
  assert.equal(plan.mockBundles.length, 0);
  assert.equal(plan.skippedFiles.length, 0);
});

test('parseMoreVaultZipPlan detects hybrid ZIP containing both nested PDFs and CBT Mock Test bundles', () => {
  const plan = parseMoreVaultZipPlan([
    { path: 'Guess Papers/Physics/Paper_1.pdf', isDir: false },
    { path: 'Mock Series/JEE_Mock_01/questions.json', isDir: false },
    { path: 'Mock Series/JEE_Mock_01/images/Q0001_q.webp', isDir: false },
    { path: 'Mock Series/JEE_Mock_01/images/Q0001_sol.webp', isDir: false },
  ]);

  assert.equal(plan.pdfItems.length, 1);
  assert.deepEqual(plan.pdfItems[0].folderSegments, ['Guess Papers', 'Physics']);

  assert.equal(plan.mockBundles.length, 1);
  assert.equal(plan.mockBundles[0].suggestedTitle, 'JEE Mock 01');
  assert.deepEqual(plan.mockBundles[0].folderSegments, ['Mock Series']);
  // Bundle images must not leak into skippedFiles
  assert.equal(plan.skippedFiles.length, 0);
});

test('parseMoreVaultZipPlan optionally strips a single outer wrapper directory', () => {
  const plan = parseMoreVaultZipPlan(
    [
      { path: 'Bundle_Wrapper/Physics/Optics.pdf', isDir: false },
      { path: 'Bundle_Wrapper/Maths/Calculus.pdf', isDir: false },
    ],
    { stripSingleRootWrapper: true }
  );

  assert.equal(plan.strippedWrapperName, 'Bundle_Wrapper');
  assert.deepEqual(plan.folderPaths, [['Maths'], ['Physics']]);
  assert.equal(plan.pdfItems[0].zipEntryPath, 'Bundle_Wrapper/Physics/Optics.pdf');
  assert.deepEqual(plan.pdfItems[0].folderSegments, ['Physics']);
});

test('buildMockTestFromBankQuestions creates playable CBT MockTestRecord and TestQuestionRecord[]', () => {
  const meta: StoredQuestionBankMeta = {
    bankId: 'qbank-phy-1',
    schemaVersion: '2.0',
    subject: 'Physics',
    subjectSlug: 'physics',
    chapter: 'Kinematics',
    chapterSlug: 'kinematics',
    chapters: ['Kinematics'],
    exam: 'JEE Main 2027',
    targets: ['STORAGE', 'MOCK'],
    totalQuestions: 2,
    typeCounts: { SCQ: 1, MCQ: 0, NUMERICAL: 1, AR: 0 },
    difficultyCounts: { EASY: 1, MEDIUM: 1, HARD: 0 },
    topics: ['1D Motion', 'Graphs'],
    createdAt: '2026-06-01T00:00:00.000Z',
  };
  const questions: StoredBankQuestion[] = [
    {
      id: 'Q0001',
      bankId: 'qbank-phy-1',
      subject: 'Physics',
      chapter: 'Kinematics',
      topic: '1D Motion',
      difficulty: 'EASY',
      type: 'SCQ',
      answer: 'B',
      marks: { correct: 4, wrong: -1 },
      questionUrl: 'https://example.com/q1.webp',
      solutionUrl: 'https://example.com/s1.webp',
      targets: ['MOCK'],
      createdAt: '2026-06-01T00:00:00.000Z',
    },
    {
      id: 'Q0002',
      bankId: 'qbank-phy-1',
      subject: 'Physics',
      chapter: 'Kinematics',
      topic: 'Graphs',
      difficulty: 'MEDIUM',
      type: 'NUMERICAL',
      answer: '14',
      marks: { correct: 4, wrong: 0 },
      questionUrl: 'https://example.com/q2.webp',
      solutionUrl: 'https://example.com/s2.webp',
      targets: ['MOCK'],
      createdAt: '2026-06-01T00:00:00.000Z',
    },
  ];

  const { test: mockTest, testQuestions } = buildMockTestFromBankQuestions({
    bankMeta: meta,
    questions,
    customTitle: 'JEE 2027 Physics Full Mock 1',
    durationMinutes: 45,
  });

  assert.equal(mockTest.status, 'published');
  assert.equal(mockTest.destination, 'cbt-mock');
  assert.equal(mockTest.totalQuestions, 2);
  assert.equal(mockTest.durationMinutes, 45);
  assert.equal(testQuestions.length, 2);
  assert.deepEqual(testQuestions[0].correctOptionIndices, [1]);
  assert.equal(testQuestions[1].questionType, 'integer');
  assert.equal(testQuestions[1].numericalAnswer, '14');
});
