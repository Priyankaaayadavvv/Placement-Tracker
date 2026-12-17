import { Link, Navigate, useParams } from 'react-router-dom';
import { dsaQuestionBank } from '../data/dsaQuestionBank.js';
import { useDsaQuestionProgress } from '../hooks/useDsaQuestionProgress.js';
import { codingPracticePath } from '../utils/problemRoutes.js';

export default function DsaProblemDetailPage() {
  const { questionId } = useParams();
  const question = dsaQuestionBank.find((item) => item.id === questionId);
  const { progressById, loading, error, bookmarkError, notice, busyQuestion, reload, save } = useDsaQuestionProgress();

  if (!question) return <Navigate to="/dsa-tracker" replace />;

  const progress = progressById[question.id] ?? { status: '', bookmarked: false };
  const statusLabel = progress.status || (progress.bookmarked ? 'Bookmarked' : 'Not started');
  const busy = busyQuestion === question.id;

  return (
    <section className="dsa-detail-page" aria-labelledby="problem-title">
      <Link className="back-to-problems" to="/dsa-tracker">← Back to Problems</Link>
      <article className="problem-detail panel">
        <header className="problem-detail-header">
          <div>
            <p className="eyebrow">PROBLEM {String(question.number).padStart(2, '0')} · ORIGINAL PRACTICE STATEMENT</p>
            <h1 id="problem-title">{question.title}</h1>
            <div className="problem-detail-tags">
              <span className={`difficulty-badge difficulty-${question.difficulty.toLowerCase()}`}>{question.difficulty}</span>
              <span className="status-badge">{question.topic}</span>
              <span className="problem-status">{loading || error ? 'Progress unavailable' : statusLabel}</span>
            </div>
          </div>
          <div className="problem-progress-actions">
            <Link className="button button-secondary" to={codingPracticePath(question.id)}>
              Open in Coding Practice
            </Link>
            <button
              aria-pressed={progress.status === 'Solved'}
              className="button button-primary"
              disabled={loading || Boolean(error) || busy}
              onClick={() => { void save(question, progress.status === 'Solved' ? '' : 'Solved', progress.bookmarked); }}
              type="button"
            >
              {progress.status === 'Solved' ? 'Solved (Unmark)' : 'Mark solved'}
            </button>
            <button
              aria-pressed={progress.status === 'Attempted'}
              className="button button-secondary"
              disabled={loading || Boolean(error) || busy}
              onClick={() => { void save(question, progress.status === 'Attempted' ? '' : 'Attempted', progress.bookmarked); }}
              type="button"
            >
              {progress.status === 'Attempted' ? 'Attempted (Unmark)' : 'Mark attempted'}
            </button>
            {progress.status === 'Pending' && (
              <button
                className="text-button"
                disabled={loading || Boolean(error) || busy}
                onClick={() => { void save(question, '', progress.bookmarked); }}
                type="button"
              >
                Clear pending
              </button>
            )}
            <button
              aria-pressed={progress.bookmarked}
              className="text-button"
              disabled={loading || Boolean(bookmarkError) || busy}
              onClick={() => { void save(question, progress.status, !progress.bookmarked); }}
              type="button"
            >
              {progress.bookmarked ? 'Remove bookmark' : 'Bookmark'}
            </button>
          </div>
        </header>

        {loading && <p className="loading-state" role="status">Loading your saved progress…</p>}
        {error && (
          <p className="notice notice-error" role="alert">
            {error}
            <button className="text-button" onClick={() => { void reload(); }} type="button">Retry</button>
          </p>
        )}
        {bookmarkError && <p className="notice notice-error" role="alert">{bookmarkError}</p>}
        {notice && <p className="notice" role="status">{notice}</p>}
        <p className="muted-copy problem-status-limitation">
          Solved and Attempted progress is saved to your authenticated account. Bookmarks are saved separately in this browser profile, can coexist with a progress state, and are not synced across browsers. Existing legacy Pending bookmarks are migrated locally; their original database rows are retained, so an unbookmarked legacy row remains visible as Pending.
        </p>

        <div className="problem-detail-content">
          <section aria-labelledby="statement-title">
            <h2 id="statement-title">Problem statement</h2>
            <p>{question.description}</p>
          </section>

          <section aria-labelledby="examples-title">
            <h2 id="examples-title">Examples</h2>
            {question.examples.map((example, index) => (
              <div className="problem-example" key={`${question.id}-example-${index}`}>
                <h3>Example {index + 1}</h3>
                <div><strong>Input</strong><pre>{example.input}</pre></div>
                <div><strong>Output</strong><pre>{example.output}</pre></div>
                {example.explanation && <p><strong>Explanation:</strong> {example.explanation}</p>}
              </div>
            ))}
          </section>

          <section aria-labelledby="constraints-title">
            <h2 id="constraints-title">Constraints</h2>
            <ul>{question.constraints.map((item) => <li key={item}>{item}</li>)}</ul>
          </section>

          <section aria-labelledby="hints-title">
            <h2 id="hints-title">Hints</h2>
            <ol>{question.hints.map((item) => <li key={item}>{item}</li>)}</ol>
          </section>

          <section aria-labelledby="complexity-title">
            <h2 id="complexity-title">Problem-solving notes</h2>
            <p><strong>Expected time:</strong> {question.complexity.time}</p>
            <p><strong>Expected space:</strong> {question.complexity.space}</p>
            <p>{question.explanation}</p>
          </section>
        </div>
      </article>
    </section>
  );
}
