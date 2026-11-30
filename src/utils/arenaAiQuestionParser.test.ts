import test from 'node:test';
import assert from 'node:assert/strict';
import { mapDeltaForLandscape } from './landscapeInputMath';
import {
  parseAiArenaQuestions,
  parseAiBubbleFormulas,
  pickCurriculumTargetForAi,
} from './arenaAiQuestionParser';

test('mapDeltaForLandscape passes through deltas in native orientation', () => {
  const vec = mapDeltaForLandscape(14, -22, false);
  assert.deepEqual(vec, { x: 14, y: -22 });
});

test('mapDeltaForLandscape rotates deltas 90deg clockwise in CSS fallback shell', () => {
  // Moving visually RIGHT in rotated-90deg-CW shell corresponds to +clientY -> local +x
  assert.deepEqual(mapDeltaForLandscape(0, 30, true), { x: 30, y: -0 });
  // Moving visually UP in rotated-90deg-CW shell corresponds to +clientX -> local -y
  assert.deepEqual(mapDeltaForLandscape(25, 0, true), { x: 0, y: -25 });
  // Combined diagonal drag
  assert.deepEqual(mapDeltaForLandscape(-12, 18, true), { x: 18, y: 12 });
});

test('pickCurriculumTargetForAi respects selected chapters and falls back to all when empty', () => {
  const targeted = pickCurriculumTargetForAi(['phy-electrostatics'], 0);
  assert.equal(targeted.chapterId, 'phy-electrostatics');
  assert.equal(targeted.subjectName, 'Physics');

  const fallback = pickCurriculumTargetForAi([], 2);
  assert.ok(fallback.chapterId.length > 0);
  assert.ok(fallback.chapterName.length > 0);
});

test('parseAiArenaQuestions validates options, clamps correctIndex, and tags ai-generated', () => {
  const parsed = parseAiArenaQuestions(
    [
      {
        id: 'q1',
        question: 'What is the escape velocity from Earth surface?',
        options: ['sqrt(gR)', 'sqrt(2gR)', '2gR', 'gR/2'],
        correctIndex: 1,
        difficulty: 'Hard',
        conceptTag: 'Gravitation',
        explanation: 'v_e = sqrt(2GM/R) = sqrt(2gR).',
      },
      {
        // Invalid entry with too few options should be filtered out
        id: 'bad',
        question: 'Broken?',
        options: ['Only one'],
        correctIndex: 0,
      },
    ],
    {
      subjectName: 'Physics',
      chapterName: 'Gravitation & Rotational Motion',
      defaultDifficulty: 'Moderate',
    }
  );

  assert.equal(parsed.length, 1);
  assert.deepEqual(parsed[0].correctOptionIndices, [1]);
  assert.equal(parsed[0].difficultyTier, 'Hard');
  assert.ok(parsed[0].publishedTargets.includes('ai-generated'));
  assert.ok(parsed[0].publishedTargets.includes('apex-arena'));
});

test('parseAiBubbleFormulas validates distinct distractors and tags AI topic', () => {
  const parsed = parseAiBubbleFormulas(
    [
      {
        displayedValue: 'Electric potential energy of two point charges q1, q2 at distance r',
        formula: 'k q₁q₂ / r',
        distractors: ['k q₁q₂ / r²', 'k q₁q₂ / r', 'q₁q₂ / ε₀', 'k q₁ / r'],
        topic: 'Electrostatics',
      },
      {
        // Missing distractors should be dropped
        displayedValue: 'Invalid formula',
        formula: 'F = ma',
        distractors: ['ma'],
      },
    ],
    {
      chapterId: 'phy-electrostatics',
      subject: 'Physics',
      chapterName: 'Electrostatics & Capacitors',
    }
  );

  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].formula, 'k q₁q₂ / r');
  assert.equal(parsed[0].distractors.length, 3);
  assert.ok(!parsed[0].distractors.includes('k q₁q₂ / r'));
  assert.ok(parsed[0].topic.includes('AI'));
});
