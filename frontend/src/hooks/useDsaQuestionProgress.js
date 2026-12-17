import { useCallback, useEffect, useMemo, useState } from 'react';
import { dsaQuestionBank } from '../data/dsaQuestionBank.js';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import {
  migrateLegacyPendingBookmarks,
  readDsaBookmarkState,
  setDsaQuestionBookmarked,
} from '../services/dsaBookmarkStorage.js';
import {
  clearDsaQuestionProgress,
  dsaQuestionBankPlatform,
  findDsaQuestionRecord,
  getDsaQuestionProgress,
  saveDsaQuestionProgress,
} from '../services/dsaQuestionProgress.js';

export function useDsaQuestionProgress() {
  const { user } = useAuth();
  const [records, setRecords] = useState([]);
  const [bookmarkState, setBookmarkState] = useState({ questionIds: [], migratedPendingRecords: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [bookmarkError, setBookmarkError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyQuestion, setBusyQuestion] = useState('');

  const reload = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    setError('');
    try {
      setRecords(await api.records.list('problems', { filters: { platform: dsaQuestionBankPlatform } }));
      return true;
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Question progress could not be loaded.');
      return false;
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    setBookmarkState({ questionIds: [], migratedPendingRecords: false });
    setBookmarkError('');
  }, [user?.id]);

  useEffect(() => {
    if (loading || error || !user?.id) return;
    try {
      const savedState = readDsaBookmarkState(window.localStorage, user.id);
      setBookmarkState(migrateLegacyPendingBookmarks(window.localStorage, user.id, savedState, records));
      setBookmarkError('');
    } catch (storageError) {
      setBookmarkError(storageError instanceof Error ? storageError.message : 'DSA bookmarks could not be loaded from this browser.');
    }
  }, [records, loading, error, user?.id]);

  const progressById = useMemo(() => Object.fromEntries(dsaQuestionBank.map((question) => {
    const record = findDsaQuestionRecord(records, question);
    return [question.id, getDsaQuestionProgress(record, bookmarkState.questionIds.includes(question.id))];
  })), [records, bookmarkState.questionIds]);

  const save = useCallback(async (question, status, bookmarked) => {
    if (!user?.id) {
      setBookmarkError('Sign in to save DSA bookmarks and progress.');
      return;
    }
    setBusyQuestion(question.id);
    if (status !== undefined && status !== progressById[question.id]?.status) setError('');
    setBookmarkError('');
    setNotice('');
    const current = progressById[question.id] ?? { status: '', bookmarked: false, record: null };
    let statusChanged = false;
    let statusCleared = false;
    let bookmarkChanged = false;
    try {
      try {
        if (status === '' && current.status !== '' && current.record?.id) {
          await clearDsaQuestionProgress(api, current.record);
          statusCleared = true;
        } else if (status && status !== current.status) {
          await saveDsaQuestionProgress(api, question, current.record, status);
          statusChanged = true;
        }
      } catch (requestError) {
        setError(requestError instanceof Error ? requestError.message : 'Question progress could not be saved.');
      }
      if (typeof bookmarked === 'boolean' && bookmarked !== current.bookmarked) {
        try {
          const nextState = setDsaQuestionBookmarked(
            window.localStorage,
            user.id,
            bookmarkState,
            question.id,
            bookmarked,
          );
          setBookmarkState(nextState);
          bookmarkChanged = true;
        } catch (storageError) {
          setBookmarkError(storageError instanceof Error ? storageError.message : 'The bookmark could not be saved in this browser.');
        }
      }
      if ((statusChanged || statusCleared) && await reload(false)) {
        setNotice(statusCleared
          ? `${question.title}: status cleared.`
          : `${question.title}: ${status.toLowerCase()}.`);
      } else if (bookmarkChanged) {
        setNotice(`${question.title}: ${bookmarked ? 'bookmarked' : 'bookmark removed'}.`);
      }
    } finally {
      setBusyQuestion('');
    }
  }, [progressById, reload, bookmarkState, user?.id]);

  return { progressById, loading, error, bookmarkError, notice, busyQuestion, reload, save };
}
