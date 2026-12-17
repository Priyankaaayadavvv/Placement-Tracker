import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  dsaQuestionBank,
  dsaTopics,
  filterDsaQuestions,
} from '../src/data/dsaQuestionBank.js';
import {
  allPracticeQuestions,
  codingPracticeQuestions,
  findPracticeQuestion,
} from '../src/data/codingPracticeQuestions.js';
import {
  clearDsaQuestionProgress,
  findDsaQuestionRecord,
  getDsaQuestionProgress,
  saveDsaQuestionProgress,
} from '../src/services/dsaQuestionProgress.js';

test('problem library uses familiar interview patterns and covers the requested topics', () => {
  const expectedTopics = [
    'Arrays', 'Strings', 'Hashing', 'Searching', 'Sorting', 'Two Pointers',
    'Sliding Window', 'Linked Lists', 'Stacks', 'Queues', 'Binary Search', 'Recursion',
    'Backtracking', 'Trees', 'BST', 'Heaps', 'Graphs', 'Greedy', 'Dynamic Programming',
    'Bit Manipulation',
  ];

  assert.deepEqual([...dsaTopics].sort(), [...expectedTopics].sort());
  assert.equal(dsaQuestionBank.length, 28);
  assert.equal(new Set(dsaQuestionBank.map((question) => question.id)).size, dsaQuestionBank.length);
  assert.equal(new Set(dsaQuestionBank.map((question) => question.title)).size, dsaQuestionBank.length);
  assert.deepEqual(
    Object.fromEntries(['Easy', 'Medium', 'Hard'].map((difficulty) => [
      difficulty,
      dsaQuestionBank.filter((question) => question.difficulty === difficulty).length,
    ])),
    { Easy: 12, Medium: 16, Hard: 0 },
  );
  for (const question of dsaQuestionBank) {
    assert.ok(question.description.length > 40);
    assert.ok(question.examples.length > 0);
    assert.ok(question.constraints.length > 0);
    assert.ok(question.hints.length > 0);
    assert.ok(question.complexity.time);
    assert.ok(question.complexity.space);
  }
});

test('problem filters use the selected topic, difficulty, title, and saved status', () => {
  const progress = {
    'two-sum': { status: '', bookmarked: true },
    'contains-duplicate': { status: 'Attempted', bookmarked: false },
  };

  assert.deepEqual(filterDsaQuestions(dsaQuestionBank, {
    topic: 'Hashing',
    difficulty: 'Easy',
    search: 'two sum',
  }, progress).map((question) => question.id), ['two-sum']);
  assert.deepEqual(
    filterDsaQuestions(dsaQuestionBank, { status: 'Bookmarked' }, progress).map((question) => question.id),
    ['two-sum'],
  );
  assert.deepEqual(
    filterDsaQuestions(dsaQuestionBank, { status: 'Not started' }, progress).length,
    dsaQuestionBank.length - 2,
  );
});

test('legacy saved progress is matched to equivalent canonical problems without dropping old records', () => {
  const legacyRecord = {
    name: 'Maximum Contiguous Score',
    topic: 'Arrays',
    platform: 'PlacementTrack Question Bank',
    status: 'Solved',
    notes: 'reviewed',
  };
  const maximumSubarray = dsaQuestionBank.find((question) => question.id === 'maximum-subarray');

  assert.equal(findDsaQuestionRecord([legacyRecord], maximumSubarray), legacyRecord);
  assert.deepEqual(getDsaQuestionProgress(legacyRecord), {
    record: legacyRecord,
    status: 'Solved',
    bookmarked: false,
  });
  assert.equal(findDsaQuestionRecord([{ ...legacyRecord, platform: 'Other' }], maximumSubarray), undefined);
});

test('question progress create/update uses only the existing DSA status schema', async () => {
  const calls = [];
  const apiClient = {
    records: {
      async create(collection, values) { calls.push({ operation: 'create', collection, values }); },
      async update(collection, id, values) { calls.push({ operation: 'update', collection, id, values }); },
      async delete(collection, id) { calls.push({ operation: 'delete', collection, id }); },
    },
  };
  const question = dsaQuestionBank.find((item) => item.id === 'two-sum');

  await saveDsaQuestionProgress(apiClient, question, null, 'Solved');
  assert.equal(calls[0].operation, 'create');
  assert.equal(calls[0].collection, 'problems');
  assert.equal(calls[0].values.platform, 'PlacementTrack Question Bank');
  assert.equal(calls[0].values.status, 'Solved');
  assert.equal(calls[0].values.notes, '');

  await saveDsaQuestionProgress(apiClient, question, {
    id: 'existing-record',
    date: '2026-12-10',
    notes: 'Keep my note.',
  }, 'Attempted');
  assert.equal(calls[1].operation, 'update');
  assert.equal(calls[1].id, 'existing-record');
  assert.equal(calls[1].values.status, 'Attempted');
  assert.equal(calls[1].values.notes, 'Keep my note.');
  assert.deepEqual(getDsaQuestionProgress(calls[1].values, true), {
    record: calls[1].values,
    status: 'Attempted',
    bookmarked: true,
  });
  await assert.rejects(saveDsaQuestionProgress(apiClient, question, null, 'Pending'), /Choose Solved or Attempted/);
  assert.equal(calls.some((call) => call.operation === 'delete'), false);

  await clearDsaQuestionProgress(apiClient, { id: 'existing-record' });
  assert.deepEqual(calls[2], { operation: 'delete', collection: 'problems', id: 'existing-record' });
  assert.equal(await clearDsaQuestionProgress(apiClient, null), null);
});

test('coding practice offers both warm-up exercises and all DSA problems', () => {
  assert.equal(codingPracticeQuestions.length, 6);
  assert.equal(allPracticeQuestions.length, dsaQuestionBank.length + codingPracticeQuestions.length);
  assert.equal(new Set(allPracticeQuestions.map((question) => question.id)).size, allPracticeQuestions.length);
  assert.ok(allPracticeQuestions.every((question) => question.examples.length > 0));
  assert.equal(findPracticeQuestion('two-sum').id, 'two-sum');
  assert.equal(findPracticeQuestion('sum-two-integers').id, 'sum-two-integers');
  assert.equal(findPracticeQuestion('unknown-id').id, allPracticeQuestions[0].id);
});
