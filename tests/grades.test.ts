import test from 'node:test';
import assert from 'node:assert/strict';
import { LETTER_GRADES, formatGpa, isLetterGrade, weightedGpa } from '../src/lib/grades';

test('the grade scale runs from AA to FF', () => {
  assert.deepEqual(LETTER_GRADES, ['AA', 'BA', 'BB', 'CB', 'CC', 'DC', 'DD', 'FF']);
});

test('only letter grades count, weighted by credits', () => {
  assert.equal(weightedGpa([{ grade: 'AA', credits: 4 }, { grade: 'CC', credits: 2 }]), (16 + 4) / 6);
  assert.equal(weightedGpa([{ grade: 'BB', credits: 3 }, { grade: '', credits: 3 }, { grade: 'W', credits: 3 }, { credits: 3 }]), 3);
  assert.equal(weightedGpa([{ grade: 'FF', credits: 3 }]), 0);
});

test('no graded course gives 0.00, and object keys are not grades', () => {
  assert.equal(formatGpa(weightedGpa([])), '0.00');
  assert.equal(isLetterGrade('constructor'), false);
  assert.equal(weightedGpa([{ grade: 'toString', credits: 3 }]), 0);
});
