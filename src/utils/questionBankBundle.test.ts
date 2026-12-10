import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBankStorageImagePath,
  evaluateBankQuestionAnswer,
  evaluateBankSession,
  parseAndValidateQuestionBankBundle,
  pruneCascadeSelections,
  sampleBankQuestionsByType,
  type StoredBankQuestion,
} from './questionBankBundle';

test('v1.0 backward-compatibility applies safe defaults for omitted schemaVersion, type, targets, and marks', () => {
  const legacyV1Json = JSON.stringify({
    chapter: 'Units and Dimensions',
    subject: 'Physics',
    exam: 'JEE Main 2027',
    totalQuestions: 1,
    questions: [
      {
        id: 'Q0001',
        topic: 'Vernier Calipers',
        difficulty: 'HARD',
        answer: 'b',
        questionImage: 'images/Q0001_q.webp',
        solutionImage: 'images/Q0001_sol.webp',
      },
    ],
  });

  const res = parseAndValidateQuestionBankBundle({
    rawJsonText: legacyV1Json,
    zipEntryPaths: ['questions.json', 'images/Q0001_q.webp', 'images/Q0001_sol.webp'],
  });

  assert.equal(res.ok, true);
  assert.equal(res.bundle?.wasLegacyV1, true);
  assert.deepEqual(res.bundle?.targets, ['STORAGE', 'DPP', 'MOCK']);
  assert.equal(res.bundle?.questions[0].type, 'SCQ');
  assert.equal(res.bundle?.questions[0].answer, 'B');
  assert.deepEqual(res.bundle?.questions[0].marks, { correct: 4, wrong: -1 });
});

test('v2.0 parses SCQ, MCQ, NUMERICAL (with answerRange), and AR and detects malformed JSON or missing images', () => {
  const v2Json = JSON.stringify({
    schemaVersion: '2.0',
    chapter: 'Units and Dimensions',
    subject: 'Physics',
    exam: 'JEE Main 2027',
    targets: ['STORAGE', 'DPP', 'MOCK'],
    totalQuestions: 4,
    questions: [
      {
        id: 'Q0001',
        type: 'SCQ',
        topic: 'Vernier Calipers',
        difficulty: 'HARD',
        answer: 'B',
        marks: { correct: 4, wrong: -1 },
        questionImage: 'images/Q0001_q.webp',
        solutionImage: 'images/Q0001_sol.webp',
      },
      {
        id: 'Q0002',
        type: 'MCQ',
        topic: 'Dimensional Formulas',
        difficulty: 'HARD',
        answer: ['A', 'C'],
        marks: { correct: 4, wrong: -2, partial: 1 },
        questionImage: 'images/Q0002_q.webp',
        solutionImage: 'images/Q0002_sol.webp',
      },
      {
        id: 'Q0003',
        type: 'NUMERICAL',
        topic: 'Percentage Error',
        difficulty: 'MEDIUM',
        answer: '13',
        answerRange: { min: 12.9, max: 13.1 },
        marks: { correct: 4, wrong: -1 },
        questionImage: 'images/Q0003_q.webp',
        solutionImage: 'images/Q0003_sol.webp',
      },
      {
        id: 'Q0004',
        type: 'AR',
        topic: 'Significant Figures',
        difficulty: 'EASY',
        answer: 'A',
        questionImage: 'images/Q0004_q.webp',
        solutionImage: 'images/Q0004_sol.webp',
      },
    ],
  });

  const valid = parseAndValidateQuestionBankBundle({
    rawJsonText: v2Json,
    zipEntryPaths: [
      'questions.json',
      'images/Q0001_q.webp',
      'images/Q0001_sol.webp',
      'images/Q0002_q.webp',
      'images/Q0002_sol.webp',
      'images/Q0003_q.webp',
      'images/Q0003_sol.webp',
      'images/Q0004_q.webp',
      'images/Q0004_sol.webp',
    ],
  });

  assert.equal(valid.ok, true);
  assert.equal(valid.summary?.totalQuestions, 4);
  assert.deepEqual(valid.summary?.typeCounts, { SCQ: 1, MCQ: 1, NUMERICAL: 1, AR: 1 });
  assert.deepEqual(valid.summary?.difficultyCounts, { EASY: 1, MEDIUM: 1, HARD: 2 });
  assert.equal(
    buildBankStorageImagePath({
      subject: 'Physics',
      chapter: 'Units and Dimensions',
      questionId: 'Q0001',
      kind: 'q',
    }),
    'banks/physics/units-and-dimensions/Q0001_q.webp'
  );

  // Missing image check
  const missingImg = parseAndValidateQuestionBankBundle({
    rawJsonText: v2Json,
    zipEntryPaths: ['questions.json', 'images/Q0001_q.webp'],
  });
  assert.equal(missingImg.ok, false);
  assert.ok(missingImg.errors.some((e) => e.includes('Missing image files')));

  // Malformed JSON check
  const malformed = parseAndValidateQuestionBankBundle({
    rawJsonText: '{ broken json ',
    zipEntryPaths: ['questions.json'],
  });
  assert.equal(malformed.ok, false);
  assert.ok(malformed.errors[0].includes('Malformed questions.json'));
});

test('scoring engine handles SCQ, AR, MCQ JEE Advanced partial marking, and NUMERICAL answerRange tolerance', () => {
  const scq: StoredBankQuestion = {
    id: 'Q1',
    bankId: 'b1',
    subject: 'Physics',
    chapter: 'Units',
    topic: 'Vernier',
    difficulty: 'EASY',
    type: 'SCQ',
    answer: 'B',
    marks: { correct: 4, wrong: -1 },
    questionUrl: 'q1.webp',
    solutionUrl: 's1.webp',
    targets: ['STORAGE', 'DPP', 'MOCK'],
    createdAt: '2026-12-10T00:00:00Z',
  };

  const mcq: StoredBankQuestion = {
    ...scq,
    id: 'Q2',
    type: 'MCQ',
    difficulty: 'HARD',
    answer: ['A', 'C'],
    marks: { correct: 4, wrong: -2, partial: 1 },
  };

  const numerical: StoredBankQuestion = {
    ...scq,
    id: 'Q3',
    type: 'NUMERICAL',
    difficulty: 'MEDIUM',
    answer: '13',
    answerRange: { min: 12.9, max: 13.1 },
    marks: { correct: 4, wrong: -1 },
  };

  // SCQ right & wrong
  assert.equal(evaluateBankQuestionAnswer(scq, 'B').marksAwarded, 4);
  assert.equal(evaluateBankQuestionAnswer(scq, 'A').marksAwarded, -1);
  assert.equal(evaluateBankQuestionAnswer(scq, null).marksAwarded, 0);

  // MCQ exact, partial subset, and negative on wrong option
  assert.equal(evaluateBankQuestionAnswer(mcq, ['C', 'A']).marksAwarded, 4);
  assert.equal(evaluateBankQuestionAnswer(mcq, ['A']).status, 'partial');
  assert.equal(evaluateBankQuestionAnswer(mcq, ['A']).marksAwarded, 1);
  assert.equal(evaluateBankQuestionAnswer(mcq, ['A', 'D']).status, 'wrong');
  assert.equal(evaluateBankQuestionAnswer(mcq, ['A', 'D']).marksAwarded, -2);

  // NUMERICAL within tolerance range and out of range
  assert.equal(evaluateBankQuestionAnswer(numerical, '13.05').status, 'correct');
  assert.equal(evaluateBankQuestionAnswer(numerical, '12.9').marksAwarded, 4);
  assert.equal(evaluateBankQuestionAnswer(numerical, '13.2').status, 'wrong');
  assert.equal(evaluateBankQuestionAnswer(numerical, '13.2').marksAwarded, -1);

  const session = evaluateBankSession([scq, mcq, numerical], {
    Q1: 'B',
    Q2: ['A'],
    Q3: '13.05',
  });
  assert.equal(session.totalScore, 9); // 4 + 1 + 4
  assert.equal(session.correctCount, 2);
  assert.equal(session.partialCount, 1);
  assert.equal(session.wrongCount, 0);
});

test('filtering and per-type random sampling never repeats questions and respects target modes', () => {
  const pool: StoredBankQuestion[] = Array.from({ length: 30 }, (_, idx) => ({
    id: `Q${idx + 1}`,
    bankId: 'b1',
    subject: idx < 20 ? 'Physics' : 'Chemistry',
    chapter: idx < 20 ? 'Units and Dimensions' : 'Mole Concept',
    topic: idx % 2 === 0 ? 'Vernier Calipers' : 'Error Analysis',
    difficulty: idx % 3 === 0 ? 'EASY' : idx % 3 === 1 ? 'MEDIUM' : 'HARD',
    type: idx < 15 ? 'SCQ' : idx < 20 ? 'NUMERICAL' : 'MCQ',
    answer: idx < 15 ? 'A' : idx < 20 ? '12' : ['A', 'B'],
    marks: idx < 20 ? { correct: 4, wrong: -1 } : { correct: 4, wrong: -2, partial: 1 },
    questionUrl: `q${idx + 1}.webp`,
    solutionUrl: `s${idx + 1}.webp`,
    targets: idx === 0 ? ['STORAGE'] : ['STORAGE', 'DPP', 'MOCK'],
    createdAt: '2026-12-10T00:00:00Z',
  }));

  const sampled = sampleBankQuestionsByType(pool, {
    targetMode: 'DPP',
    subjects: ['Physics'],
    chapters: ['Units and Dimensions'],
    topics: [],
    difficulties: [],
    countsByType: { SCQ: 10, MCQ: 0, NUMERICAL: 5, AR: 0 },
  });

  // Q1 has targets: ['STORAGE'] only, so excluded from DPP -> 14 SCQs available
  assert.equal(sampled.availableByType.SCQ, 14);
  assert.equal(sampled.availableByType.NUMERICAL, 5);
  assert.equal(sampled.sampled.length, 15);
  assert.equal(new Set(sampled.sampled.map((q) => q.id)).size, 15);
  assert.equal(sampled.sampled.some((q) => q.id === 'Q1'), false);
});

test('multi-chapter bundle preserves per-question q.chapter || bundleJson.chapter and registers all unique chapters', () => {
  const multiChapterJson = JSON.stringify({
    schemaVersion: '2.0',
    subject: 'Physics',
    chapter: 'JEE 2027 Complete Class 11 Physics Pack',
    chapters: [
      'Basic Maths & Vectors',
      'Units and Measurements',
      'Motion in a Straight Line (1D)',
    ],
    exam: 'JEE Main 2027',
    totalQuestions: 4,
    questions: [
      {
        id: 'Q1',
        chapter: 'Basic Maths & Vectors',
        type: 'SCQ',
        topic: 'Dot & Cross Product',
        difficulty: 'EASY',
        answer: 'A',
        questionImage: 'images/Q1_q.webp',
        solutionImage: 'images/Q1_sol.webp',
      },
      {
        id: 'Q2',
        chapter: 'Units and Measurements',
        type: 'NUMERICAL',
        topic: 'Vernier Calipers',
        difficulty: 'HARD',
        answer: '2.46',
        questionImage: 'images/Q2_q.webp',
        solutionImage: 'images/Q2_sol.webp',
      },
      {
        id: 'Q3',
        chapter: 'Motion in a Straight Line (1D)',
        type: 'SCQ',
        topic: 'Kinematics Graphs',
        difficulty: 'MEDIUM',
        answer: 'C',
        questionImage: 'images/Q3_q.webp',
        solutionImage: 'images/Q3_sol.webp',
      },
      {
        id: 'Q4',
        // Omitted q.chapter -> falls back to top-level bundleJson.chapter
        type: 'AR',
        topic: 'General Physics',
        difficulty: 'MEDIUM',
        answer: 'B',
        questionImage: 'images/Q4_q.webp',
        solutionImage: 'images/Q4_sol.webp',
      },
    ],
  });

  const res = parseAndValidateQuestionBankBundle({
    rawJsonText: multiChapterJson,
    zipEntryPaths: [
      'questions.json',
      'images/Q1_q.webp',
      'images/Q1_sol.webp',
      'images/Q2_q.webp',
      'images/Q2_sol.webp',
      'images/Q3_q.webp',
      'images/Q3_sol.webp',
      'images/Q4_q.webp',
      'images/Q4_sol.webp',
    ],
  });

  assert.equal(res.ok, true);
  assert.equal(res.bundle?.questions[0].chapter, 'Basic Maths & Vectors');
  assert.equal(res.bundle?.questions[1].chapter, 'Units and Measurements');
  assert.equal(res.bundle?.questions[2].chapter, 'Motion in a Straight Line (1D)');
  assert.equal(res.bundle?.questions[3].chapter, 'JEE 2027 Complete Class 11 Physics Pack');
  assert.deepEqual(res.summary?.chapters, [
    'Basic Maths & Vectors',
    'Units and Measurements',
    'Motion in a Straight Line (1D)',
    'JEE 2027 Complete Class 11 Physics Pack',
  ]);
});

test('dynamic Subject -> Chapter -> Topic cascading filters topics and auto-deselects invalid topics', () => {
  const pool: StoredBankQuestion[] = [
    {
      id: 'P1',
      bankId: 'b1',
      subject: 'Physics',
      chapter: 'Basic Maths & Vectors',
      topic: 'Dot & Cross Product',
      difficulty: 'EASY',
      type: 'SCQ',
      answer: 'A',
      marks: { correct: 4, wrong: -1 },
      questionUrl: 'p1.webp',
      solutionUrl: 'p1s.webp',
      targets: ['STORAGE', 'DPP', 'MOCK'],
      createdAt: '2026-12-10T00:00:00Z',
    },
    {
      id: 'P2',
      bankId: 'b1',
      subject: 'Physics',
      chapter: 'Units and Measurements',
      topic: 'Vernier Calipers',
      difficulty: 'HARD',
      type: 'NUMERICAL',
      answer: '2.46',
      marks: { correct: 4, wrong: -1 },
      questionUrl: 'p2.webp',
      solutionUrl: 'p2s.webp',
      targets: ['STORAGE', 'DPP', 'MOCK'],
      createdAt: '2026-12-10T00:00:00Z',
    },
    {
      id: 'C1',
      bankId: 'b2',
      subject: 'Chemistry',
      chapter: 'Mole Concept',
      topic: 'Limiting Reagent',
      difficulty: 'MEDIUM',
      type: 'SCQ',
      answer: 'C',
      marks: { correct: 4, wrong: -1 },
      questionUrl: 'c1.webp',
      solutionUrl: 'c1s.webp',
      targets: ['STORAGE', 'DPP', 'MOCK'],
      createdAt: '2026-12-10T00:00:00Z',
    },
  ];

  // Selecting Subject = Physics (no chapter) shows only Physics topics
  const physicsAll = pruneCascadeSelections({
    pool,
    selectedSubjects: ['Physics'],
    selectedChapters: [],
    selectedTopics: ['Limiting Reagent', 'Vernier Calipers'],
  });
  assert.deepEqual(physicsAll.availableChapters, ['Basic Maths & Vectors', 'Units and Measurements']);
  assert.deepEqual(physicsAll.availableTopics, ['Dot & Cross Product', 'Vernier Calipers']);
  assert.deepEqual(physicsAll.prunedTopics, ['Vernier Calipers']); // Chemistry topic pruned!

  // Selecting Chapter = Basic Maths & Vectors immediately restricts Topics and deselects Vernier Calipers
  const vectorsOnly = pruneCascadeSelections({
    pool,
    selectedSubjects: ['Physics'],
    selectedChapters: ['Basic Maths & Vectors'],
    selectedTopics: ['Vernier Calipers', 'Dot & Cross Product'],
  });
  assert.deepEqual(vectorsOnly.availableTopics, ['Dot & Cross Product']);
  assert.deepEqual(vectorsOnly.prunedTopics, ['Dot & Cross Product']);
});
