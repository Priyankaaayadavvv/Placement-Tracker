import { localDateString } from '../utils/dateUtils.js';

export const dsaQuestionBankPlatform = 'PlacementTrack Question Bank';

export function findDsaQuestionRecord(records, question) {
  return records.find((record) => {
    if (record.platform !== dsaQuestionBankPlatform) return false;
    if (record.name === question.title && record.topic === question.topic) return true;
    return question.legacyRecords?.some((legacy) => record.name === legacy.name && record.topic === legacy.topic) ?? false;
  });
}

export function getDsaQuestionProgress(record, bookmarked = false) {
  if (!record) return { record: null, status: '', bookmarked };
  return {
    record,
    status: record.status === 'Pending' && bookmarked ? '' : record.status,
    bookmarked,
  };
}

export async function saveDsaQuestionProgress(apiClient, question, record, status) {
  if (!['Solved', 'Attempted'].includes(status)) {
    throw new Error('Choose Solved or Attempted to update problem progress.');
  }
  const values = {
    name: question.title,
    topic: question.topic,
    difficulty: question.difficulty,
    platform: dsaQuestionBankPlatform,
    status,
    date: record?.date ?? localDateString(),
    url: record?.url ?? '',
    notes: record?.notes ?? '',
  };

  if (record) return apiClient.records.update('problems', record.id, values);
  return apiClient.records.create('problems', values);
}

export async function clearDsaQuestionProgress(apiClient, record) {
  if (!record?.id) return null;
  return apiClient.records.delete('problems', record.id);
}
