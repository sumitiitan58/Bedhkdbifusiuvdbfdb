import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ensureUniqueSerialCodes,
  generateNextPdfSerialCode,
  matchesAdminSerialQuery,
} from './pdfSerialNumber';
import type { StudyMaterialRecord } from '../types';

function makeMat(overrides: Partial<StudyMaterialRecord>): StudyMaterialRecord {
  return {
    id: overrides.id ?? 'mat-1',
    title: overrides.title ?? 'Electrostatics DPP 01',
    subjectId: overrides.subjectId ?? 'subj-physics',
    chapterId: overrides.chapterId ?? 'chap-jee27-phy-19',
    sectionName: overrides.sectionName ?? 'DPPs',
    resourceType: overrides.resourceType ?? 'DPPs',
    mediaType: 'pdf',
    cohorts: overrides.cohorts ?? ['class-12-jee', 'jee-dropper'],
    fileUrl: overrides.fileUrl ?? 'https://example.com/dpp1.pdf',
    ...overrides,
  };
}

test('generateNextPdfSerialCode creates readable monotonic unique serial codes per subject and track', () => {
  const s1 = generateNextPdfSerialCode({
    subjectId: 'subj-physics',
    cohorts: ['class-12-jee', 'jee-dropper'],
    existingSerials: [],
  });
  assert.equal(s1, 'PSKM-PHY-12J-0001');

  const s2 = generateNextPdfSerialCode({
    subjectId: 'subj-physics',
    cohorts: ['class-12-jee', 'jee-dropper'],
    existingSerials: [s1],
  });
  assert.equal(s2, 'PSKM-PHY-12J-0002');

  const s3 = generateNextPdfSerialCode({
    subjectId: 'subj-biology',
    cohorts: ['class-11-neet', 'neet-dropper'],
    existingSerials: [s1, s2],
  });
  assert.equal(s3, 'PSKM-BIO-11N-0001');

  const s4 = generateNextPdfSerialCode({
    subjectId: 'subj-sst',
    cohorts: ['class-10'],
    existingSerials: [s1, s2, s3],
  });
  assert.equal(s4, 'PSKM-SST-10C-0001');
});

test('ensureUniqueSerialCodes preserves existing unique codes and resolves missing or duplicate serials', () => {
  const list: StudyMaterialRecord[] = [
    makeMat({ id: 'mat-1', serialCode: 'PSKM-PHY-12J-0001' }),
    makeMat({ id: 'mat-2', serialCode: 'PSKM-PHY-12J-0001' }), // duplicate!
    makeMat({ id: 'mat-3' }), // missing!
  ];

  const assigned = ensureUniqueSerialCodes(list);
  const codes = assigned.map((m) => m.serialCode);
  assert.equal(new Set(codes).size, 3);
  assert.equal(codes[0], 'PSKM-PHY-12J-0001');
  assert.equal(codes[1], 'PSKM-PHY-12J-0002');
  assert.equal(codes[2], 'PSKM-PHY-12J-0003');
});

test('matchesAdminSerialQuery supports exact, partial, and hyphen-insensitive admin serial searches', () => {
  const mat = makeMat({ serialCode: 'PSKM-CHM-11J-0042' });
  assert.equal(matchesAdminSerialQuery(mat, 'PSKM-CHM-11J-0042'), true);
  assert.equal(matchesAdminSerialQuery(mat, 'pskmchm11j0042'), true);
  assert.equal(matchesAdminSerialQuery(mat, '0042'), true);
  assert.equal(matchesAdminSerialQuery(mat, 'CHM-11J'), true);
  assert.equal(matchesAdminSerialQuery(mat, '9999'), false);
  assert.equal(matchesAdminSerialQuery(mat, ''), false);
});
