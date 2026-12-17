import assert from 'node:assert/strict';
import { test } from 'node:test';
import { codingPracticePath, dsaProblemPath } from '../src/utils/problemRoutes.js';

test('DSA problem detail and coding practice question links stay in their own sections', () => {
  assert.equal(dsaProblemPath('two-sum'), '/dsa-tracker/two-sum');
  assert.equal(dsaProblemPath('search / rotated'), '/dsa-tracker/search%20%2F%20rotated');
  assert.equal(codingPracticePath('array-basics'), '/coding-practice?question=array-basics');
  assert.notEqual(dsaProblemPath('two-sum'), codingPracticePath('two-sum'));
});
