import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildConvertedCbtFromPdf,
  isConvertibleDppPdf,
  resolveBlueprintMarkingScheme,
} from './pdfDppToCbt';
import type { StudyMaterialRecord } from '../types';

test('isConvertibleDppPdf detects DPP & PYQ practice PDFs and ignores videos/notes', () => {
  assert.equal(
    isConvertibleDppPdf({
      title: 'Electrostatics DPP 01',
      sectionName: 'DPPs',
      resourceType: 'DPPs',
      mediaType: 'pdf',
      fileUrl: 'https://firebasestorage.googleapis.com/v0/b/test/o/dpp.pdf',
    }),
    true
  );

  assert.equal(
    isConvertibleDppPdf({
      title: 'Electrostatics Chapter PYQs',
      sectionName: 'Chapter PYQs',
      resourceType: 'Chapter PYQs',
      mediaType: 'pdf',
      fileUrl: 'https://firebasestorage.googleapis.com/v0/b/test/o/pyq.pdf',
    }),
    true
  );

  assert.equal(
    isConvertibleDppPdf({
      title: 'Electrostatics Handwritten Notes',
      sectionName: 'Notes',
      resourceType: 'Notes',
      mediaType: 'pdf',
      fileUrl: 'https://firebasestorage.googleapis.com/v0/b/test/o/notes.pdf',
    }),
    false
  );

  assert.equal(
    isConvertibleDppPdf({
      title: 'Electrostatics DPP Video Solution',
      sectionName: 'DPPs',
      resourceType: 'DPPs',
      mediaType: 'video',
      fileUrl: 'https://youtu.be/abc',
    }),
    false
  );
});

test('resolveBlueprintMarkingScheme follows 2026-27 Blueprint marking rules', () => {
  const jee = resolveBlueprintMarkingScheme(['class-12-jee', 'jee-dropper'], 25);
  assert.equal(jee.positiveMarks, 4);
  assert.equal(jee.negativeMarks, 1);
  assert.equal(jee.negativeMarkingEnabled, true);
  assert.equal(jee.examType, 'JEE Main');

  const neet = resolveBlueprintMarkingScheme(['class-11-neet'], 25);
  assert.equal(neet.positiveMarks, 4);
  assert.equal(neet.negativeMarks, 1);
  assert.equal(neet.examType, 'NEET UG');

  const board = resolveBlueprintMarkingScheme(['class-10'], 20);
  assert.equal(board.positiveMarks, 1);
  assert.equal(board.negativeMarks, 0);
  assert.equal(board.negativeMarkingEnabled, false);
  assert.equal(board.examType, 'Board Exam');
});

test('buildConvertedCbtFromPdf preserves exact PDF title, subject, chapter, serialCode, and classes with Dropper mirror', () => {
  const sourcePdf: StudyMaterialRecord = {
    id: 'mat-elec-dpp-01',
    serialCode: 'PSKM-PHY-12J-0007',
    title: 'Electrostatics Master DPP 01 (Gauss Law)',
    subjectId: 'subj-physics',
    chapterId: 'chap-jee27-phy-19',
    sectionName: 'DPPs',
    resourceType: 'DPPs',
    mediaType: 'pdf',
    cohorts: ['class-12-jee'],
    fileUrl: 'https://firebasestorage.googleapis.com/v0/b/demo/o/dpp1.pdf',
  };

  const { testRecord, questionRecords } = buildConvertedCbtFromPdf({
    material: sourcePdf,
    subjectName: 'Physics',
    chapterName: 'Electrostatics',
    extractedQuestions: [
      {
        questionNumber: 1,
        subjectName: 'Physics',
        questionType: 'single-mcq',
        questionText: 'Electric flux through a closed surface enclosing charge q is:',
        optionTexts: ['q / ε0', 'q · ε0', '2q / ε0', '0'],
        correctOptionIndices: [0],
        solutionText: 'By Gauss law, Φ = q_in / ε0.',
      },
      {
        questionNumber: 2,
        subjectName: 'Physics',
        questionType: 'integer',
        questionText: 'Find net electric field in N/C at center of symmetric dipole.',
        numericalAnswer: '4',
        solutionText: 'Symmetric superposition yields 4 N/C.',
      },
    ],
    nowIso: '2026-12-09T10:00:00.000Z',
  });

  assert.equal(testRecord.title, 'Electrostatics Master DPP 01 (Gauss Law)');
  assert.equal(testRecord.destination, 'dpp');
  assert.equal(testRecord.status, 'published');
  assert.equal(testRecord.subjectId, 'subj-physics');
  assert.equal(testRecord.chapterId, 'chap-jee27-phy-19');
  assert.equal(testRecord.sourceMaterialId, 'mat-elec-dpp-01');
  assert.equal(testRecord.sourceSerialCode, 'PSKM-PHY-12J-0007');
  assert.ok(testRecord.cohortIds?.includes('class-12-jee'));
  assert.ok(testRecord.cohortIds?.includes('jee-dropper'));
  assert.equal(testRecord.totalQuestions, 2);
  assert.equal(testRecord.totalMarks, 8);
  assert.equal(questionRecords.length, 2);
  assert.equal(questionRecords[0].questionType, 'single-mcq');
  assert.equal(questionRecords[1].questionType, 'integer');
  assert.equal(questionRecords[1].numericalAnswer, '4');
});
