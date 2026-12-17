import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../services/api.js';
import { localDateString } from '../utils/dateUtils.js';

const RecordsContext = createContext(null);

const collectionNames = ['problems', 'goals', 'projects', 'internships'];
const emptyRecords = () => Object.fromEntries(collectionNames.map((name) => [name, []]));

export function RecordsProvider({ children }) {
  const [records, setRecords] = useState(emptyRecords);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const refreshRecords = useCallback(async (collection = 'goals', options = {
    filters: { date: localDateString() },
    limit: 100,
    offset: 0,
  }) => {
    setLoading(true);
    setError('');
    try {
      const loaded = await api.records.list(collection, options);
      setRecords((current) => ({ ...current, [collection]: loaded }));
      return true;
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Records could not be loaded from the server.');
      return false;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshRecords('goals');
  }, [refreshRecords]);

  const addRecord = useCallback(async (collection, values) => {
    setError('');
    try {
      const record = await api.records.create(collection, values);
      if (collection === 'goals' && record.date === localDateString()) {
        setRecords((current) => ({ ...current, goals: [...current.goals, record] }));
      }
      return record;
    } catch (mutationError) {
      setError(mutationError instanceof Error ? mutationError.message : 'The record could not be saved.');
      throw mutationError;
    }
  }, []);

  const updateRecord = useCallback(async (collection, id, values, baseRecord) => {
    const existing = baseRecord ?? records[collection]?.find((record) => record.id === id);
    if (!existing) throw new Error('This record is no longer available. Reload the list and try again.');
    setError('');
    try {
      const updated = await api.records.update(collection, id, { ...existing, ...values });
      if (collection === 'goals') {
        setRecords((current) => {
          const currentGoals = current.goals.filter((record) => record.id !== id && record.date === localDateString());
          return {
            ...current,
            goals: updated.date === localDateString() ? [...currentGoals, updated] : currentGoals,
          };
        });
      }
      return updated;
    } catch (mutationError) {
      setError(mutationError instanceof Error ? mutationError.message : 'The record could not be updated.');
      throw mutationError;
    }
  }, [records]);

  const deleteRecord = useCallback(async (collection, id) => {
    setError('');
    try {
      await api.records.delete(collection, id);
      setRecords((current) => ({ ...current, [collection]: (current[collection] ?? []).filter((record) => record.id !== id) }));
    } catch (mutationError) {
      setError(mutationError instanceof Error ? mutationError.message : 'The record could not be deleted.');
      throw mutationError;
    }
  }, []);

  const value = useMemo(() => ({
    records, loading, error, refreshRecords, addRecord, updateRecord, deleteRecord,
  }), [
    records, loading, error, refreshRecords, addRecord, updateRecord, deleteRecord,
  ]);

  return <RecordsContext.Provider value={value}>{children}</RecordsContext.Provider>;
}

export function useRecords() {
  const context = useContext(RecordsContext);
  if (!context) throw new Error('useRecords must be used within RecordsProvider.');
  return context;
}