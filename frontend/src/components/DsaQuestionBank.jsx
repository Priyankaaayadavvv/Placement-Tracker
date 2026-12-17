import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { dsaQuestionBank, dsaTopics, filterDsaQuestions } from '../data/dsaQuestionBank.js';
import { useDsaQuestionProgress } from '../hooks/useDsaQuestionProgress.js';
import { dsaProblemPath } from '../utils/problemRoutes.js';

const progressFilters = ['Not started', 'Solved', 'Attempted', 'Pending', 'Bookmarked'];

export default function DsaQuestionBank() {
  const { progressById, loading, error, bookmarkError, notice, reload } = useDsaQuestionProgress();
  const [topic, setTopic] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const progressAvailable = !loading && !error;
  const visibleQuestions = useMemo(() => filterDsaQuestions(dsaQuestionBank, {
    topic,
    difficulty,
    search,
    status: progressAvailable ? status : '',
  }, progressById), [topic, difficulty, search, status, progressAvailable, progressById]);
  const solvedCount = progressAvailable
    ? Object.values(progressById).filter((item) => item.status === 'Solved').length
    : null;

  return (
    <section className="dsa-library panel" aria-labelledby="dsa-library-title">
      <div className="panel-heading dsa-library-heading">
        <div>
          <p className="eyebrow">PLACEMENTTRACK · PROBLEM LIBRARY</p>
          <h1 id="dsa-library-title">DSA Tracker</h1>
          <p className="muted-copy">Interview patterns with original statements. Open a problem to review it and record your progress.</p>
        </div>
        <div className="question-progress" aria-label={progressAvailable ? `${solvedCount} of ${dsaQuestionBank.length} problems solved` : 'Saved progress unavailable'}>
          <strong>{progressAvailable ? `${solvedCount}/${dsaQuestionBank.length}` : '—'}</strong>
          <span>{progressAvailable ? `solved · ${Math.round((solvedCount / dsaQuestionBank.length) * 100)}%` : 'progress unavailable'}</span>
          <div className="progress-track"><span style={{ width: `${progressAvailable ? Math.round((solvedCount / dsaQuestionBank.length) * 100) : 0}%` }} /></div>
        </div>
      </div>

      <div className="question-bank-filters">
        <label className="search-field">
          <span className="sr-only">Search problem titles</span>
          <input onChange={(event) => setSearch(event.target.value)} placeholder="Search problem titles" type="search" value={search} />
        </label>
        <label className="filter-field">
          <span className="sr-only">Filter by topic</span>
          <select onChange={(event) => setTopic(event.target.value)} value={topic}>
            <option value="">All topics</option>
            {dsaTopics.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label className="filter-field">
          <span className="sr-only">Filter by difficulty</span>
          <select onChange={(event) => setDifficulty(event.target.value)} value={difficulty}>
            <option value="">All difficulties</option>
            {['Easy', 'Medium', 'Hard'].map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
        <label className="filter-field">
          <span className="sr-only">Filter by completion status</span>
          <select disabled={!progressAvailable} onChange={(event) => setStatus(event.target.value)} value={status}>
            <option value="">All statuses</option>
            {progressFilters.map((item) => <option key={item} value={item}>{item}</option>)}
          </select>
        </label>
      </div>

      {error && (
        <p className="notice notice-error" role="alert">
          {error}
          <button className="text-button" onClick={() => { void reload(); }} type="button">Retry</button>
        </p>
      )}
      {bookmarkError && <p className="notice notice-error" role="alert">{bookmarkError}</p>}
      {notice && <p className="notice" role="status">{notice}</p>}
      {loading && <p className="loading-state" role="status">Loading your saved problem progress…</p>}

      {visibleQuestions.length ? (
        <div className="table-wrap dsa-table-scroll">
          <table className="data-table dsa-problem-table">
            <thead>
              <tr><th scope="col">#</th><th scope="col">Title</th><th scope="col">Difficulty</th><th scope="col">Topic</th><th scope="col">Status</th></tr>
            </thead>
            <tbody>
              {visibleQuestions.map((question) => (
                <tr key={question.id}>
                  <td className="problem-number">{question.number}</td>
                  <th scope="row"><Link className="problem-title-link" to={dsaProblemPath(question.id)}>{question.title}</Link></th>
                  <td><span className={`difficulty-badge difficulty-${question.difficulty.toLowerCase()}`}>{question.difficulty}</span></td>
                  <td>{question.topic}</td>
                  <td>
                    {!progressAvailable
                      ? <span className="problem-status unavailable">Unavailable</span>
                      : <>
                        <span className={`problem-status ${(progressById[question.id].status || (progressById[question.id].bookmarked ? 'Bookmarked' : 'Not started')).toLowerCase().replace(/\s+/g, '-')}`}>
                          {progressById[question.id].status || (progressById[question.id].bookmarked ? 'Bookmarked' : 'Not started')}
                        </span>
                        {progressById[question.id].status && progressById[question.id].bookmarked && <span className="problem-status bookmarked"> · Bookmarked</span>}
                      </>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="empty-state question-empty">
          <h2>No matching problems</h2>
          <p>Adjust your title search or topic, difficulty, and status filters.</p>
        </div>
      )}
      <p className="question-result-count" aria-live="polite">
        Showing {visibleQuestions.length} of {dsaQuestionBank.length} problems.
      </p>
    </section>
  );
}
