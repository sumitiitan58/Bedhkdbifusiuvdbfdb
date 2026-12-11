import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeItemProgressPercent,
  formatZipBytes,
  isDuplicateZipFile,
  pickNextUploadableJobId,
  summarizeZipImportQueue,
  type ZipImportJobSummaryLike,
} from './questionBankImportQueue';

describe('questionBankImportQueue', () => {
  it('summarizes mixed multi-ZIP queue states and batch progress accurately', () => {
    const items: ZipImportJobSummaryLike[] = [
      { id: 'z1', fileName: 'physics_1.zip', fileSizeBytes: 2048, status: 'completed', totalQuestions: 100 },
      { id: 'z2', fileName: 'physics_2.zip', fileSizeBytes: 4096, status: 'uploading', progressPercent: 50, totalQuestions: 120 },
      { id: 'z3', fileName: 'chem_1.zip', fileSizeBytes: 1024, status: 'ready', totalQuestions: 80 },
      { id: 'z4', fileName: 'bad.zip', fileSizeBytes: 512, status: 'failed', totalQuestions: 0 },
    ];

    const summary = summarizeZipImportQueue(items);
    assert.equal(summary.total, 4);
    assert.equal(summary.completed, 1);
    assert.equal(summary.uploading, 1);
    assert.equal(summary.ready, 1);
    assert.equal(summary.failed, 1);
    assert.equal(summary.activeCount, 1);
    assert.equal(summary.isWorking, true);
    assert.equal(summary.totalQuestions, 300);
    assert.equal(summary.completedQuestions, 100);
    // Tracked non-failed items = 3 (100 + 50 + 0) / 3 = 50%
    assert.equal(summary.overallPercent, 50);
  });

  it('detects active duplicates while allowing retry of failed/cancelled files', () => {
    const existing: ZipImportJobSummaryLike[] = [
      { id: 'z1', fileName: 'Kinematics.zip', fileSizeBytes: 50000, status: 'ready' },
      { id: 'z2', fileName: 'Optics.zip', fileSizeBytes: 80000, status: 'failed' },
      { id: 'z3', fileName: 'Electrostatics.zip', fileSizeBytes: 60000, status: 'cancelled' },
    ];

    assert.equal(isDuplicateZipFile(existing, { name: 'kinematics.zip', size: 50000 }), true);
    assert.equal(isDuplicateZipFile(existing, { name: 'Kinematics.zip', size: 50001 }), false);
    assert.equal(isDuplicateZipFile(existing, { name: 'Optics.zip', size: 80000 }), false);
    assert.equal(isDuplicateZipFile(existing, { name: 'Electrostatics.zip', size: 60000 }), false);
  });

  it('picks the next ready ZIP job in FIFO order', () => {
    const items: ZipImportJobSummaryLike[] = [
      { id: 'z1', fileName: 'a.zip', fileSizeBytes: 10, status: 'completed' },
      { id: 'z2', fileName: 'b.zip', fileSizeBytes: 10, status: 'failed' },
      { id: 'z3', fileName: 'c.zip', fileSizeBytes: 10, status: 'ready' },
      { id: 'z4', fileName: 'd.zip', fileSizeBytes: 10, status: 'ready' },
    ];
    assert.equal(pickNextUploadableJobId(items), 'z3');
    assert.equal(pickNextUploadableJobId(items.slice(0, 2)), null);
  });

  it('computes safe clamped progress percentages and byte labels', () => {
    assert.equal(computeItemProgressPercent('uploading', 0), 5);
    assert.equal(computeItemProgressPercent('uploading', 140), 100);
    assert.equal(computeItemProgressPercent('completed', 10), 100);
    assert.equal(computeItemProgressPercent('validating'), 4);
    assert.equal(formatZipBytes(1024 * 1024 * 2.5), '2.50 MB');
    assert.equal(formatZipBytes(450 * 1024), '450 KB');
  });
});
