import { useEffect, useState } from 'react';
import { api } from '../services/api.js';
import { useRecords } from '../hooks/useRecords.js';
import { formatDate, localDateString } from '../utils/dateUtils.js';
import { downloadCsv } from '../utils/csvExport.js';
import RecordDialog from './RecordDialog.jsx';

const pageSize = 25;

function distinctValues(records, key) {
  return [...new Set(records.map((record) => record[key]).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function csvColumns(config) {
  return [
    { key: 'id', label: 'ID' },
    ...config.fields.map((field) => ({ key: field.name, label: field.label })),
    { key: 'createdAt', label: 'Created at' },
    { key: 'updatedAt', label: 'Updated at' },
  ];
}

export default function TrackerPage({ collection, config }) {
  const { addRecord, updateRecord, deleteRecord } = useRecords();
  const [items, setItems] = useState([]);
  const [count, setCount] = useState(0);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [stats, setStats] = useState(null);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState({});
  const [sortBy, setSortBy] = useState('');
  const [sortOrder, setSortOrder] = useState('asc');
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState(null);
  const [notice, setNotice] = useState('');
  const [goalDate, setGoalDate] = useState(localDateString());
  const [goalSummary, setGoalSummary] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const totalPages = Math.max(1, Math.ceil(count / pageSize));
  const hasSearchOrFilters = Boolean(query.trim() || Object.values(filters).some(Boolean));

  useEffect(() => {
    let active = true;
    setListLoading(true);
    setListError('');
    const timer = window.setTimeout(async () => {
      try {
        const requestFilters = { ...filters };
        if (collection === 'goals') requestFilters.date = goalDate;
        const result = await api.records.page(collection, {
          search: query,
          filters: requestFilters,
          sortBy: sortBy || undefined,
          sortOrder,
          limit: pageSize,
          offset: page * pageSize,
        });
        if (!active) return;
        if (result.items.length === 0 && result.count > 0 && page > 0) {
          setCount(result.count);
          setPage(Math.max(0, Math.ceil(result.count / pageSize) - 1));
          return;
        }
        setItems(result.items);
        setCount(result.count);
      } catch (requestError) {
        if (!active) return;
        setItems([]);
        setCount(0);
        setListError(requestError instanceof Error ? requestError.message : 'Records could not be loaded.');
      } finally {
        if (active) setListLoading(false);
      }
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [collection, filters, goalDate, page, query, refreshKey, sortBy, sortOrder]);

  useEffect(() => {
    if (collection !== 'goals') return undefined;
    let active = true;
    api.analytics.goals(goalDate).then((result) => {
      if (active) setGoalSummary(result.daily.find((day) => day.date === goalDate) ?? null);
    }).catch((requestError) => {
      if (active) setListError(requestError instanceof Error ? requestError.message : 'Goal progress could not be loaded.');
    });
    return () => { active = false; };
  }, [collection, goalDate, refreshKey]);

  useEffect(() => {
    let active = true;
    const loadStats = collection === 'problems'
      ? api.analytics.dsa().then((result) => ({
          counts: { Solved: result.solved, Attempted: result.attempted, Pending: result.pending },
          filterOptions: { topic: result.byTopic.map((item) => item.label) },
        }))
      : collection === 'internships'
        ? api.analytics.internships(localDateString()).then((result) => ({
            counts: {
              total: result.total,
              ...Object.fromEntries(result.byStatus.map((item) => [item.status, item.count])),
            },
            filterOptions: result.filterOptions,
          }))
        : Promise.resolve(null);
    loadStats.then((result) => {
      if (active) setStats(result);
    }).catch((requestError) => {
      if (active) setListError(requestError instanceof Error ? requestError.message : 'Tracker statistics could not be loaded.');
    });
    return () => { active = false; };
  }, [collection, refreshKey]);

  const startRecord = (record = {}) => {
    setNotice('');
    setEditing(record);
  };

  async function save(values) {
    const isEditing = Boolean(editing?.id);
    try {
      const saved = isEditing
        ? await updateRecord(collection, editing.id, values, editing)
        : await addRecord(collection, collection === 'goals' ? { ...values, completed: false } : values);
      setEditing(null);
      setNotice(collection === 'goals' && values.priority && saved?.priority !== values.priority
        ? `Goal ${isEditing ? 'updated' : 'saved'}, but its priority was not persisted by the database.`
        : isEditing ? 'Changes saved.' : 'Record added.');
      setRefreshKey((current) => current + 1);
      return true;
    } catch (saveError) {
      setNotice(saveError instanceof Error ? saveError.message : 'The record could not be saved.');
      throw saveError;
    }
  }

  async function remove(record) {
    const label = record.name ?? record.title ?? record.company;
    if (!window.confirm(`Delete "${label}"? This cannot be undone.`)) return;
    try {
      await deleteRecord(collection, record.id);
      setNotice('Record deleted.');
      setRefreshKey((current) => current + 1);
    } catch (deleteError) {
      setNotice(deleteError instanceof Error ? deleteError.message : 'The record could not be deleted.');
    }
  }

  async function toggleGoal(record) {
    const completed = !record.completed;
    try {
      await updateRecord(collection, record.id, {
        completed,
        completedAt: completed ? new Date().toISOString() : '',
      }, record);
      setNotice(completed ? 'Goal marked complete.' : 'Goal marked incomplete.');
      setRefreshKey((current) => current + 1);
    } catch (updateError) {
      setNotice(updateError instanceof Error ? updateError.message : 'The goal could not be updated.');
    }
  }

  async function exportRecords() {
    try {
      const rows = await api.records.list(collection, {
        search: query,
        filters: collection === 'goals' ? { ...filters, date: goalDate } : filters,
        sortBy: sortBy || undefined,
        sortOrder,
      });
      downloadCsv(`${collection}-export.csv`, rows, csvColumns(config));
      setNotice(`Exported ${rows.length} ${rows.length === 1 ? 'record' : 'records'}.`);
    } catch (exportError) {
      setNotice(exportError instanceof Error ? exportError.message : 'The export could not be created.');
    }
  }

  function clearFilters() {
    setQuery('');
    setFilters({});
    setSortBy('');
    setSortOrder('asc');
    setPage(0);
    if (collection === 'goals') setGoalDate(localDateString());
  }

  return (
    <section className="tracker-page" aria-labelledby="page-title">
      <div className="page-heading-row">
        <div>
          <p className="eyebrow">PREPARATION WORKSPACE</p>
          <h1 id="page-title">{config.title}</h1>
          <p className="page-description">{config.description}</p>
        </div>
        <div className="tracker-actions">
          <button className="button button-secondary" onClick={() => { void exportRecords(); }} type="button">Export CSV</button>
          <button className="button button-primary" onClick={() => startRecord()} type="button"><span aria-hidden="true">+</span> {config.addLabel}</button>
        </div>
      </div>

      {config.stat && stats && (
        <div className="mini-stats" aria-label={`${config.title} summary`}>
          {config.stat.values.map((value) => (
            <div className="mini-stat" key={typeof value === 'string' ? value : value.key}>
              <span>{typeof value === 'string' ? value : value.label}</span>
              <strong>{stats.counts[typeof value === 'string' ? value : value.key] ?? 0}</strong>
            </div>
          ))}
        </div>
      )}

      {goalSummary && (
        <section className="goal-summary" aria-label="Selected day goal completion">
          <div><span className="summary-label">COMPLETION</span><strong>{goalSummary.completionPercentage}%</strong><span>{goalSummary.completed} of {goalSummary.total} complete</span></div>
          <div className="progress-track goal-progress"><span style={{ width: `${goalSummary.completionPercentage}%` }} /></div>
          <label className="date-picker">View day<input aria-label="Choose goal date" onChange={(event) => { setGoalDate(event.target.value); setPage(0); }} type="date" value={goalDate} /></label>
        </section>
      )}

      {listError && <p className="notice notice-error" role="alert">{listError}</p>}
      {notice && <p className="notice" role="status">{notice}</p>}

      <div className="list-toolbar">
        <label className="search-field"><span className="sr-only">Search {config.title}</span><input onChange={(event) => { setQuery(event.target.value); setPage(0); }} placeholder={config.searchPlaceholder} type="search" value={query} /></label>
        <div className="filter-group">
          {config.filters.map(({ key, label, options: configuredOptions }) => {
            const values = config.fields.find((field) => field.name === key)?.options
              ?? stats?.filterOptions[key]
              ?? distinctValues(items, key);
            const options = configuredOptions ?? values.map((value) => ({ value, label: value }));
            return (
              <label className="filter-field" key={key}>
                <span className="sr-only">Filter by {key}</span>
                <select onChange={(event) => { setFilters({ ...filters, [key]: event.target.value }); setPage(0); }} value={filters[key] ?? ''}>
                  <option value="">{label}</option>
                  {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
            );
          })}
          {config.sortOptions && (
            <>
              <label className="filter-field">
                <span className="sr-only">Sort records by</span>
                <select onChange={(event) => { setSortBy(event.target.value); setPage(0); }} value={sortBy}>
                  <option value="">Default order</option>
                  {config.sortOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </label>
              <label className="filter-field">
                <span className="sr-only">Sort direction</span>
                <select onChange={(event) => { setSortOrder(event.target.value); setPage(0); }} value={sortOrder}>
                  <option value="asc">Ascending</option>
                  <option value="desc">Descending</option>
                </select>
              </label>
            </>
          )}
          <button className="text-button" onClick={clearFilters} type="button">Clear filters</button>
        </div>
      </div>

      {collection === 'problems' && stats && (
        <p className="tracker-summary">{stats.counts.Solved} solved <span>·</span> {stats.counts.Attempted} attempted <span>·</span> {stats.counts.Pending} pending</p>
      )}

      {listLoading ? (
        <p className="loading-state" role="status">Loading records from your account…</p>
      ) : listError && items.length === 0 ? (
        <div className="empty-state" role="status">
          <h2>Records are unavailable</h2>
          <p>They could not be loaded from the server. Your browser data was not used as a fallback.</p>
          <button className="button button-secondary" onClick={() => setRefreshKey((current) => current + 1)} type="button">Try again</button>
        </div>
      ) : items.length === 0 ? (
        <div className="empty-state">
          <span className="empty-mark" aria-hidden="true">{hasSearchOrFilters ? '⌕' : '＋'}</span>
          <h2>{hasSearchOrFilters ? 'No matching records' : config.emptyTitle}</h2>
          <p>{hasSearchOrFilters ? 'Try another search, date, or clear the selected filters.' : config.emptyText}</p>
          {!hasSearchOrFilters && <button className="button button-secondary" onClick={() => startRecord()} type="button">{config.addLabel}</button>}
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr>{config.columns.map((column) => <th key={column.key} scope="col">{column.label}</th>)}<th scope="col"><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {items.map((record) => (
                <tr key={record.id}>
                  {config.columns.map((column) => <td key={column.key}>{renderCell(record, column, collection, toggleGoal)}</td>)}
                  <td className="row-actions">
                    <button aria-label={`Edit ${record.name ?? record.title ?? record.company}`} className="text-button" onClick={() => startRecord(record)} type="button">Edit</button>
                    <button aria-label={`Delete ${record.name ?? record.title ?? record.company}`} className="text-button is-danger" onClick={() => { void remove(record); }} type="button">Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="pagination-controls">
        <p className="result-count">Showing {count ? page * pageSize + 1 : 0}–{Math.min((page + 1) * pageSize, count)} of {count} {count === 1 ? 'record' : 'records'}</p>
        <div>
          <button className="button button-secondary" disabled={page === 0 || listLoading} onClick={() => setPage((value) => Math.max(0, value - 1))} type="button">Previous</button>
          <span>Page {Math.min(page + 1, totalPages)} of {totalPages}</span>
          <button className="button button-secondary" disabled={page + 1 >= totalPages || listLoading} onClick={() => setPage((value) => value + 1)} type="button">Next</button>
        </div>
      </div>

      {editing !== null && <RecordDialog config={config} onClose={() => setEditing(null)} onSave={save} record={editing.id ? editing : null} />}
    </section>
  );
}

function renderCell(record, column, collection, toggleGoal) {
  const value = record[column.key];
  if (column.type === 'toggle') {
    return <label className="check-control"><input aria-label={`${record.title}: mark ${record.completed ? 'incomplete' : 'complete'}`} checked={Boolean(value)} onChange={() => { void toggleGoal(record); }} type="checkbox" /><span>{value ? 'Complete' : 'Pending'}</span></label>;
  }
  if (column.type === 'date') return formatDate(value);
  if (column.type === 'followUp') {
    if (!value) return '—';
    const date = localDateString();
    const terminal = ['Selected', 'Rejected', 'Withdrawn'].includes(record.status);
    const overdue = value < date && !terminal;
    const dueToday = value === date && !terminal;
    const upcoming = value > date && !terminal;
    if (dueToday) return <span className="follow-up-due-today">Due today · {formatDate(value)}</span>;
    if (upcoming) return <span className="follow-up-upcoming">Upcoming · {formatDate(value)}</span>;
    return <span className={overdue ? 'follow-up-overdue' : ''}>{formatDate(value)}{overdue ? ' · Overdue' : ''}</span>;
  }
  if (column.type === 'badge') return <span className={`status-badge ${String(value ?? '').toLowerCase().replaceAll(' ', '-')}`}>{value || '—'}</span>;
  if (column.type === 'progress') return <div className="progress-cell"><div aria-label={`${value ?? 0}% complete`} className="progress-track"><span style={{ width: `${Math.min(100, Math.max(0, Number(value) || 0))}%` }} /></div><span>{Number(value) || 0}%</span></div>;
  if (column.type === 'link') return record.url ? <a href={record.url} rel="noreferrer" target="_blank">{value}</a> : <strong>{value || '—'}</strong>;
  if (column.type === 'stipend') {
    if (record.stipendAmount === undefined || record.stipendAmount === null) return '—';
    return `${Number(record.stipendAmount).toLocaleString(undefined, { maximumFractionDigits: 2 })} ${record.stipendCurrency ?? ''}`.trim();
  }
  if (column.type === 'description') {
    if (!value) return '—';
    const preview = value.length > 100 ? `${value.slice(0, 97)}…` : value;
    return <span title={value}>{preview}</span>;
  }
  if (column.key === 'name' || column.key === 'company' || column.key === 'title') return <strong>{value || '—'}</strong>;
  if (collection === 'problems' && column.key === 'platform' && record.url) return <a href={record.url} rel="noreferrer" target="_blank">{value}</a>;
  return value || '—';
}
