import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CBSE_CLASS_9_CHAPTERS,
  CBSE_CLASS_10_CHAPTERS,
  CBSE_CLASS_11_BOARD_CHAPTERS,
  CBSE_CLASS_12_BOARD_CHAPTERS,
  MASTER_BLUEPRINT_FIVE_SECTIONS,
  NEET_2026_27_80_CHAPTERS,
} from './masterCurriculum2026_27';

test('Master Blueprint defines the exact uniform 5-section learning pipeline', () => {
  assert.equal(MASTER_BLUEPRINT_FIVE_SECTIONS.length, 5);
  assert.deepEqual(
    MASTER_BLUEPRINT_FIVE_SECTIONS.map((s) => s.title),
    ['Notes', 'Formula Sheets', 'Mind Maps', 'PYQs / DPP', 'DPP (Objective Mock)']
  );
});

test('NEET UG 2026-27 master syllabus matches exact 80-chapter unified NMC/NTA counts', () => {
  assert.equal(NEET_2026_27_80_CHAPTERS.length, 80);
  const phy = NEET_2026_27_80_CHAPTERS.filter((c) => c.subjectId === 'subj-physics');
  const chem = NEET_2026_27_80_CHAPTERS.filter((c) => c.subjectId === 'subj-chemistry');
  const bio = NEET_2026_27_80_CHAPTERS.filter((c) => c.subjectId === 'subj-biology');
  assert.equal(phy.length, 27);
  assert.equal(chem.length, 24);
  assert.equal(bio.length, 29);

  const class11Neet = NEET_2026_27_80_CHAPTERS.filter((c) => c.cohorts.includes('class-11-neet'));
  const class12Neet = NEET_2026_27_80_CHAPTERS.filter((c) => c.cohorts.includes('class-12-neet'));
  const dropperNeet = NEET_2026_27_80_CHAPTERS.filter((c) => c.cohorts.includes('neet-dropper'));
  assert.equal(class11Neet.length, 42);
  assert.equal(class12Neet.length, 38);
  assert.equal(dropperNeet.length, 80);
});

test('CBSE Classes 9, 10, 11 Board, and 12 Board chapter counts match 2026-27 Blueprint', () => {
  assert.equal(CBSE_CLASS_9_CHAPTERS.filter((c) => c.subjectId === 'subj-mathematics').length, 14);
  assert.equal(CBSE_CLASS_9_CHAPTERS.filter((c) => c.subjectId === 'subj-science').length, 13);
  assert.equal(CBSE_CLASS_9_CHAPTERS.filter((c) => c.subjectId === 'subj-sst').length, 20);

  assert.equal(CBSE_CLASS_10_CHAPTERS.filter((c) => c.subjectId === 'subj-mathematics').length, 14);
  assert.equal(CBSE_CLASS_10_CHAPTERS.filter((c) => c.subjectId === 'subj-science').length, 13);
  assert.equal(CBSE_CLASS_10_CHAPTERS.filter((c) => c.subjectId === 'subj-sst').length, 22);

  assert.equal(CBSE_CLASS_11_BOARD_CHAPTERS.filter((c) => c.subjectId === 'subj-physics').length, 14);
  assert.equal(CBSE_CLASS_11_BOARD_CHAPTERS.filter((c) => c.subjectId === 'subj-chemistry').length, 9);
  assert.equal(CBSE_CLASS_11_BOARD_CHAPTERS.filter((c) => c.subjectId === 'subj-mathematics').length, 14);
  assert.equal(CBSE_CLASS_11_BOARD_CHAPTERS.filter((c) => c.subjectId === 'subj-biology').length, 19);

  assert.equal(CBSE_CLASS_12_BOARD_CHAPTERS.filter((c) => c.subjectId === 'subj-physics').length, 14);
  assert.equal(CBSE_CLASS_12_BOARD_CHAPTERS.filter((c) => c.subjectId === 'subj-chemistry').length, 10);
  assert.equal(CBSE_CLASS_12_BOARD_CHAPTERS.filter((c) => c.subjectId === 'subj-mathematics').length, 13);
  assert.equal(CBSE_CLASS_12_BOARD_CHAPTERS.filter((c) => c.subjectId === 'subj-biology').length, 13);
});
