import { dsaQuestionBank } from '../data/dsaQuestionBank.js';
import { findDsaQuestionRecord } from './dsaQuestionProgress.js';

const storagePrefix = 'placementtrack.dsa-bookmarks.v1';

function storageKey(userId) {
  if (!userId) throw new Error('A signed-in account is required to access saved bookmarks.');
  return `${storagePrefix}.${encodeURIComponent(userId)}`;
}

export function readDsaBookmarkState(storage, userId) {
  const raw = storage.getItem(storageKey(userId));
  if (!raw) return { questionIds: [], migratedPendingRecords: false };
  const parsed = JSON.parse(raw);
  if (
    !parsed
    || parsed.version !== 1
    || !Array.isArray(parsed.questionIds)
    || parsed.questionIds.some((id) => typeof id !== 'string')
    || typeof parsed.migratedPendingRecords !== 'boolean'
  ) {
    throw new Error('Saved DSA bookmarks are invalid. Remove or repair the local bookmark data before continuing.');
  }
  return parsed;
}

export function migrateLegacyPendingBookmarks(storage, userId, state, records) {
  if (state.migratedPendingRecords) return state;
  const legacyIds = dsaQuestionBank.flatMap((question) => {
    const record = findDsaQuestionRecord(records, question);
    return record?.status === 'Pending' ? [question.id] : [];
  });
  const next = {
    version: 1,
    questionIds: [...new Set([...state.questionIds, ...legacyIds])],
    migratedPendingRecords: true,
  };
  storage.setItem(storageKey(userId), JSON.stringify(next));
  return next;
}

export function setDsaQuestionBookmarked(storage, userId, state, questionId, bookmarked) {
  const questionIds = new Set(state.questionIds);
  if (bookmarked) questionIds.add(questionId);
  else questionIds.delete(questionId);
  const next = {
    version: 1,
    questionIds: [...questionIds],
    migratedPendingRecords: true,
  };
  storage.setItem(storageKey(userId), JSON.stringify(next));
  return next;
}
