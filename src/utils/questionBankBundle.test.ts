import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBankStorageImagePath,
  evaluateBankQuestionAnswer,
  evaluateBankSession,
  parseAndValidateQuestionBankBundle,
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
