import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createInternshipSampleRecords, isPlacementTrackSampleRecord } from '../src/data/internshipSampleData.js';
import { dsaQuestionBank } from '../src/data/dsaQuestionBank.js';
import {
  deleteCodeSnippet,
  readCodeSnippets,
  renameCodeSnippet,
  saveCodeSnippet,
  updateCodeSnippet,
} from '../src/services/codeSnippets.js';
import {
  migrateLegacyPendingBookmarks,
  readDsaBookmarkState,
  setDsaQuestionBookmarked,
} from '../src/services/dsaBookmarkStorage.js';
import {
  dsaQuestionBankPlatform,
  getDsaQuestionProgress,
  saveDsaQuestionProgress,
} from '../src/services/dsaQuestionProgress.js';

function createStorage() {
  const values = new Map();
  return {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) { values.set(key, String(value)); },
  };
}

test('coding snippets save, update, and remove independently for each signed-in browser profile', () => {
  const storage = createStorage();
  const first = saveCodeSnippet(storage, 'user-one', {
    name: 'Binary search',
    language: 'javascript',
    sourceCode: 'console.log(1)',
    stdin: '2',
  });
  assert.throws(() => saveCodeSnippet(storage, 'user-one', {
    name: 'binary search',
    language: 'python',
    sourceCode: 'print(2)',
    stdin: '',
  }), /already exists/);

  const updated = updateCodeSnippet(storage, 'user-one', first.id, {
    language: 'python',
    sourceCode: 'print(2)',
    stdin: '',
  });
  const renamed = renameCodeSnippet(storage, 'user-one', first.id, 'Binary search notes');

  assert.equal(updated.id, first.id);
  assert.equal(updated.sourceCode, 'print(2)');
  assert.equal(renamed.name, 'Binary search notes');
  assert.deepEqual(readCodeSnippets(storage, 'user-two'), []);
  assert.deepEqual(deleteCodeSnippet(storage, 'user-one', renamed.id), []);
  assert.throws(() => saveCodeSnippet(storage, 'user-one', {
    name: '  ',
    language: 'javascript',
    sourceCode: '',
    stdin: '',
  }), /Enter a name/);
});

test('legacy pending DSA records migrate to separate bookmarks without replacing completion states', () => {
  const storage = createStorage();
  const question = dsaQuestionBank.find((item) => item.id === 'two-sum');
  const existingState = readDsaBookmarkState(storage, 'user-one');
  const records = [{
    platform: dsaQuestionBankPlatform,
    name: question.title,
    topic: question.topic,
    status: 'Pending',
  }];
  const migrated = migrateLegacyPendingBookmarks(storage, 'user-one', existingState, records);

  assert.deepEqual(migrated.questionIds, ['two-sum']);
  assert.equal(getDsaQuestionProgress(records[0], migrated.questionIds.includes('two-sum')).status, '');
  const completed = getDsaQuestionProgress({ ...records[0], status: 'Solved' }, true);
  assert.equal(completed.status, 'Solved');
  assert.equal(completed.bookmarked, true);

  const unbookmarked = setDsaQuestionBookmarked(storage, 'user-one', migrated, 'two-sum', false);
  assert.deepEqual(unbookmarked.questionIds, []);
  assert.equal(getDsaQuestionProgress(records[0], false).status, 'Pending');
  assert.deepEqual(readDsaBookmarkState(storage, 'user-two').questionIds, []);
});

test('DSA status updates use the existing schema and never delete records to represent bookmarks', async () => {
  const calls = [];
  const apiClient = {
    records: {
      async create(collection, values) { calls.push({ operation: 'create', collection, values }); },
      async update(collection, id, values) { calls.push({ operation: 'update', collection, id, values }); },
      async delete(collection, id) { calls.push({ operation: 'delete', collection, id }); },
    },
  };
  const question = dsaQuestionBank.find((item) => item.id === 'two-sum');
  const record = { id: 'existing', date: '2026-12-10', notes: 'Keep my note.' };

  await saveDsaQuestionProgress(apiClient, question, record, 'Solved');
  assert.deepEqual(calls[0], {
    operation: 'update',
    collection: 'problems',
    id: 'existing',
    values: {
      name: question.title,
      topic: question.topic,
      difficulty: question.difficulty,
      platform: dsaQuestionBankPlatform,
      status: 'Solved',
      date: '2026-12-10',
      url: '',
      notes: 'Keep my note.',
    },
  });
  await assert.rejects(saveDsaQuestionProgress(apiClient, question, record, 'Pending'), /Choose Solved or Attempted/);
  assert.equal(calls.some((call) => call.operation === 'delete'), false);
});

test('internship examples are opt-in, clearly labelled, dated, and use only supported statuses', () => {
  const samples = createInternshipSampleRecords('2026-12-20');
  assert.equal(samples.length, 6);
  assert.equal(new Set(samples.map((record) => record.notes)).size, samples.length);
  assert.ok(samples.every(isPlacementTrackSampleRecord));
  assert.ok(samples.every((record) => record.notes.includes('Fictional demonstration record')));
  assert.ok(samples.every((record) => ['Applied', 'Assessment', 'Interview', 'Selected', 'Rejected'].includes(record.status)));
  assert.equal(samples[0].applicationDate, '2026-12-11');
  assert.equal(samples[0].followUpDate, '2026-12-23');
  assert.equal('location' in samples[0], false);
});
