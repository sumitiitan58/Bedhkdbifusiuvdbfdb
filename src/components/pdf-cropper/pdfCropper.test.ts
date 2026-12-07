import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  computeCropSubRects,
  detectCardRectsFromRowDensity,
  detectVerticalSplitFromColumnDensity,
  isHeaderOrFooterLine,
  parseCardMetadataFromText,
  parseDocumentHeaderMetadata,
  parsePageRange,
} from './pdfDetector';
import { parseAiExtractionResponse } from './aiExtractor';
import {
  buildQuestionsManifest,
  buildQuestionsZipBundle,
  slugifyChapterForZip,
} from './zipExporter';
import type { CroppedQuestionCard } from './types';

test('parsePageRange handles All, ranges, lists, reversed bounds, and clamping', () => {
  assert.deepEqual(parsePageRange('All', 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(parsePageRange('', 4), [1, 2, 3, 4]);
  assert.deepEqual(parsePageRange('1-3', 20), [1, 2, 3]);
  assert.deepEqual(parsePageRange('5, 1-3, 10-8, 999', 12), [1, 2, 3, 5, 8, 9, 10]);
  assert.deepEqual(parsePageRange('invalid', 3), [1, 2, 3]);
  assert.deepEqual(parsePageRange('1-5', 0), []);
});

test('isHeaderOrFooterLine filters Prepskm banners and Page X of Y footers without touching question text', () => {
  assert.equal(isHeaderOrFooterLine('Page 12 of 94', 0.97), true);
  assert.equal(isHeaderOrFooterLine('prepskm.in', 0.98), true);
  assert.equal(isHeaderOrFooterLine('PREPSKM Master Question Bank', 0.02), true);
  assert.equal(isHeaderOrFooterLine('Q001 | Trigonometry | EASY', 0.14), false);
  assert.equal(isHeaderOrFooterLine('Answer: (A)', 0.52), false);
});

test('parseDocumentHeaderMetadata extracts Chapter Name, Subject, Class, and Exam from Page 1 headers', () => {
  const meta = parseDocumentHeaderMetadata(
    [
      { text: 'PREPSKM.IN MASTER QUESTION BANK', normY: 0.03, fontSize: 10 },
      { text: 'Basic Maths & Vectors', normY: 0.08, fontSize: 22 },
      { text: 'Physics · Class 11 · JEE Main 2027', normY: 0.12, fontSize: 12 },
    ],
    'random_upload.pdf'
  );
  assert.equal(meta.chapter, 'Basic Maths & Vectors');
  assert.equal(meta.subject, 'Physics');
  assert.equal(meta.classLabel, 'Class 11');
  assert.equal(meta.exam, 'JEE Main 2027');
  assert.equal(meta.headerFound, true);

  // Filename fallback when Page 1 has no readable header text
  const fallbackMeta = parseDocumentHeaderMetadata([], 'Class12_Physics_Electrostatics_JEE_2027.pdf');
  assert.equal(fallbackMeta.chapter, 'Electrostatics');
  assert.equal(fallbackMeta.subject, 'Physics');
  assert.equal(fallbackMeta.classLabel, 'Class 12');
  assert.equal(fallbackMeta.headerFound, false);
});

test('parseCardMetadataFromText extracts QID, Topic, Difficulty, Answer Key, and flags missing answers', () => {
  const parsed = parseCardMetadataFromText(
    'Q042 | Trigonometry | EASY  If sin(x) = 3/5, find cos(x). (A) 4/5 (B) 3/4 (C) 5/3 (D) 1/2  Answer: (A) Core Concept: Pythagorean identity.',
    1
  );
  assert.equal(parsed.id, 'Q042');
  assert.equal(parsed.topic, 'Trigonometry');
  assert.equal(parsed.difficulty, 'EASY');
  assert.equal(parsed.answer, 'A');
  assert.equal(parsed.flagged, false);
  assert.equal(parsed.confidence, 'high');

  const hardNum = parseCardMetadataFromText(
    'Q.105 Topic: Vectors HARD Find the dot product of A and B. Correct Answer: 14',
    105
  );
  assert.equal(hardNum.id, 'Q105');
  assert.equal(hardNum.topic, 'Vectors');
  assert.equal(hardNum.difficulty, 'HARD');
  assert.equal(hardNum.answer, '14');
  assert.equal(hardNum.flagged, false);

  const missingAns = parseCardMetadataFromText('Find the value of x in the circuit shown.', 7);
  assert.equal(missingAns.id, 'Q007');
  assert.equal(missingAns.answer, '');
  assert.equal(missingAns.flagged, true);
});

test('detectVerticalSplitFromColumnDensity detects crisp divider line and whitespace gutter cleanly', () => {
  // Simulate 500px wide card with a dark vertical divider at x = 260 (52%)
  const withDivider = new Float32Array(500).fill(0.08);
  withDivider[259] = 0.78;
  withDivider[260] = 0.85;
  withDivider[261] = 0.72;
  const splitA = detectVerticalSplitFromColumnDensity(withDivider, 0.52);
  assert.ok(splitA >= 0.51 && splitA <= 0.53, `Expected ~0.52, got ${splitA}`);

  // Simulate 500px wide card with a pure whitespace gutter between x=240..275 (~51.5%)
  const withGutter = new Float32Array(500).fill(0.15);
  for (let x = 240; x <= 275; x++) withGutter[x] = 0.0;
  const splitB = detectVerticalSplitFromColumnDensity(withGutter, 0.52);
  assert.ok(splitB >= 0.5 && splitB <= 0.53, `Expected gutter center ~0.515, got ${splitB}`);
});

test('detectCardRectsFromRowDensity splits 3 bordered cards and ignores top header / bottom footer', () => {
  const width = 1000;
  const height = 1400;
  const rows = new Float32Array(height).fill(0);

  // Header banner (y = 10..40) — should be ignored
  for (let y = 10; y <= 40; y++) rows[y] = 0.4;
  // Card 1 (y = 110..460)
  for (let y = 110; y <= 460; y++) rows[y] = 0.2;
  // Card 2 (y = 510..860)
  for (let y = 510; y <= 860; y++) rows[y] = 0.2;
  // Card 3 (y = 910..1260)
  for (let y = 910; y <= 1260; y++) rows[y] = 0.2;
  // Footer (y = 1350..1385) — should be ignored
  for (let y = 1350; y <= 1385; y++) rows[y] = 0.3;

  const rects = detectCardRectsFromRowDensity(
    rows,
    () => ({ leftPx: 50, rightPx: 950 }),
    width,
    height
  );

  assert.equal(rects.length, 3);
  assert.ok(rects[0].y > 0.06 && rects[0].y < 0.09);
  assert.ok(rects[1].y > 0.34 && rects[1].y < 0.38);
  assert.ok(rects[2].y > 0.63 && rects[2].y < 0.67);

  const sub = computeCropSubRects(rects[0], 0.52);
  assert.ok(sub.questionRect.width < sub.fullRect.width * 0.53);
  assert.ok(sub.solutionRect.x > sub.questionRect.x + sub.questionRect.width);
});

test('parseAiExtractionResponse normalizes 0-1000 [ymin, xmin, ymax, xmax] bboxes cleanly', () => {
  const result = parseAiExtractionResponse({
    provider: 'gemini-2.5-flash',
    extraction: {
      chapterName: 'Basic Maths & Vectors',
      subject: 'Physics',
      exam: 'JEE Main 2027',
      questions: [
        {
          qId: 'Q001',
          topic: 'Trigonometry',
          difficulty: 'EASY',
          answer: '(A)',
          bbox: [100, 40, 420, 960],
        },
      ],
    },
  });

  assert.equal(result.chapterName, 'Basic Maths & Vectors');
  assert.equal(result.subject, 'Physics');
  assert.equal(result.questions.length, 1);
  assert.equal(result.questions[0].answer, 'A');
  assert.deepEqual(result.questions[0].bbox, {
    x: 0.04,
    y: 0.1,
    width: 0.92,
    height: 0.32,
  });
});

test('zipExporter builds exact questions.json schema and packages /images/ + questions.json into ZIP', async () => {
  const sampleCards: CroppedQuestionCard[] = [
    {
      uid: 'u1',
      id: 'Q001',
      pageNumber: 1,
      chapter: 'Basic Maths & Vectors',
      subject: 'Physics',
      exam: 'JEE Main 2027',
      topic: 'Trigonometry',
      difficulty: 'EASY',
      answer: 'A',
      bbox: { x: 0.05, y: 0.1, width: 0.9, height: 0.3 },
      splitRatio: 0.52,
      detectionSource: 'vector',
      confidence: 'high',
      flagged: false,
      questionBlob: new Blob([new Uint8Array([82, 73, 70, 70])], { type: 'image/webp' }),
      solutionBlob: new Blob([new Uint8Array([82, 73, 70, 70])], { type: 'image/webp' }),
    },
  ];

  assert.equal(slugifyChapterForZip('Basic Maths & Vectors'), 'Basic_Maths_and_Vectors');

  const manifest = buildQuestionsManifest(
    { chapter: 'Basic Maths & Vectors', subject: 'Physics', exam: 'JEE Main 2027' },
    sampleCards,
    'both',
    'webp'
  );
  assert.deepEqual(manifest, {
    chapter: 'Basic Maths & Vectors',
    subject: 'Physics',
    exam: 'JEE Main 2027',
    totalQuestions: 1,
    questions: [
      {
        id: 'Q001',
        topic: 'Trigonometry',
        difficulty: 'EASY',
        answer: 'A',
        questionImage: 'images/Q001_q.webp',
        solutionImage: 'images/Q001_sol.webp',
      },
    ],
  });

  const { blob, fileName } = await buildQuestionsZipBundle({
    meta: { chapter: 'Basic Maths & Vectors', subject: 'Physics', exam: 'JEE Main 2027' },
    cards: sampleCards,
    cropMode: 'both',
    format: 'webp',
  });
  assert.equal(fileName, 'Basic_Maths_and_Vectors_Questions_Bundle.zip');

  const loadedZip = await JSZip.loadAsync(await blob.arrayBuffer());
  assert.ok(loadedZip.file('questions.json'), 'Missing root questions.json in ZIP');
  assert.ok(loadedZip.file('images/Q001_q.webp'), 'Missing images/Q001_q.webp in ZIP');
  assert.ok(loadedZip.file('images/Q001_sol.webp'), 'Missing images/Q001_sol.webp in ZIP');

  const parsedJson = JSON.parse(await loadedZip.file('questions.json')!.async('string'));
  assert.equal(parsedJson.totalQuestions, 1);
  assert.equal(parsedJson.questions[0].id, 'Q001');
});
