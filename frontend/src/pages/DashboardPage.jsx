import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useRecords } from '../hooks/useRecords.js';
import { api } from '../services/api.js';
import { formatDate, localDateString } from '../utils/dateUtils.js';

function Metric({ label, value, detail, to }) {
  return (
    <Link className="metric-card" to={to}>
      <span className="metric-label">{label}</span>
      <strong className="metric-value">{value}</strong>
      <span className="metric-detail">{detail}</span>
    </Link>
  );
}

const activityLabels = {
  dsa: 'DSA problem',
  goal: 'Daily goal',
  project: 'Project',
  projectProgress: 'Project progress',
  internship: 'Application',
};

export default function DashboardPage() {
  const { records, loading: recordsLoading, error: recordsError, refreshRecords, updateRecord } = useRecords();
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const today = localDateString();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

  const refreshSummary = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setSummary(await api.dashboard.summary(today, timeZone));
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Dashboard data could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [today, timeZone]);

  useEffect(() => {
    void refreshSummary();
  }, [refreshSummary]);

  async function toggleGoal(goal) {
    const completed = !goal.completed;
    try {
      await updateRecord('goals', goal.id, { completed, completedAt: completed ? new Date().toISOString() : '' }, goal);
      await refreshSummary();
    } catch {
      setError('The goal could not be updated. Check the records error above and try again.');
    }
  }

  const todayGoals = records.goals.filter((goal) => goal.date === today);

  return (
    <section className="dashboard-page dashboard-content" aria-labelledby="page-title">
      {(recordsError || error) && (
        <p className="notice notice-error" role="alert">
          {error || recordsError}
          <button className="text-button" onClick={() => { void refreshRecords(); void refreshSummary(); }} type="button">Retry</button>
        </p>
      )}
      {loading || recordsLoading ? (
        <p className="loading-state" role="status">Loading your dashboard from your account…</p>
      ) : !summary ? (
        <div className="empty-state" role="status">
          <h2>Dashboard is unavailable</h2>
          <p>The summary could not be loaded from the server. No browser data was used as a fallback.</p>
          <button className="button button-secondary" onClick={() => { void refreshRecords(); void refreshSummary(); }} type="button">Try again</button>
        </div>
      ) : (
        <>
          {!summary.projectProgressHistory.available && (
            <p className="notice" role="status">{summary.projectProgressHistory.message}</p>
          )}
          {summary.goalPriority && !summary.goalPriority.available && (
            <p className="notice" role="status">{summary.goalPriority.message}</p>
          )}
          <div className="dashboard-intro">
            <div>
              <p className="eyebrow">PLACEMENTTRACK · YOUR PREPARATION, IN ONE PLACE</p>
              <h1 id="page-title">Make steady<br /><span>progress count.</span></h1>
              <p className="page-description">A clear view of your practice, goals, projects, and applications.</p>
            </div>
            <div className="today-stamp"><span>TODAY</span><strong>{new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'short', day: 'numeric' }).format(new Date())}</strong></div>
          </div>

          <div className="metric-grid">
            <Metric detail={`${summary.dsa.pending + summary.dsa.attempted} pending or attempted`} label="DSA solved" to="/dsa-tracker" value={`${summary.dsa.solved} / ${summary.dsa.total}`} />
            <Metric detail={`${summary.goals.completed} of ${summary.goals.total} complete today`} label="Today's goals" to="/daily-goals" value={`${summary.goals.completionPercentage}%`} />
            <Metric detail="Not marked completed" label="Active projects" to="/project-tracker" value={summary.projects.active} />
            <Metric detail={`${summary.internships.byStatus.Interview} at interview stage`} label="Applications" to="/internship-tracker" value={`${summary.internships.applied} / ${summary.internships.total}`} />
            <Metric detail={`${summary.streak.longest} longest · ${summary.streak.totalActiveDays} active days`} label="Current streak" to="/analytics" value={`${summary.streak.current} days`} />
            <Metric detail={`${summary.streak.weeklyConsistency.activeDays} active days this week`} label="Weekly consistency" to="/analytics" value={`${summary.streak.weeklyConsistency.percentage}%`} />
            <Metric detail={`${summary.trackedPreparationProgress.completedEquivalent} completed-equivalent of ${summary.trackedPreparationProgress.total} tracked items`} label="Tracked preparation progress" to="/analytics" value={`${summary.trackedPreparationProgress.percentage}%`} />
          </div>

          <div className="dashboard-panels">
            <section className="panel today-panel" aria-labelledby="today-title">
              <div className="panel-heading"><div><p className="eyebrow">DAILY FOCUS</p><h2 id="today-title">Today's goals</h2></div><Link className="inline-link" to="/daily-goals">View all <span aria-hidden="true">↗</span></Link></div>
              {todayGoals.length ? (
                <ul className="goal-list">
                  {todayGoals.slice(0, 5).map((goal) => (
                    <li className={goal.completed ? 'is-complete' : ''} key={goal.id}>
                      <label className="check-control"><input aria-label={`${goal.title}: mark ${goal.completed ? 'incomplete' : 'complete'}`} checked={Boolean(goal.completed)} onChange={() => { void toggleGoal(goal); }} type="checkbox" /><span className="sr-only">{goal.completed ? 'Completed' : 'Pending'}</span></label>
                      <span className="goal-title">{goal.title}</span><span className="status-badge">{goal.category}</span>
                      <span className={summary.goalPriority?.available && goal.priority ? `priority-indicator priority-${goal.priority.toLowerCase()}` : 'priority-indicator priority-unavailable'}>
                        {summary.goalPriority?.available ? goal.priority ? `${goal.priority} priority` : 'Priority not recorded' : 'Priority unavailable'}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : <div className="panel-empty"><p>No goals planned for today.</p><Link className="inline-link" to="/daily-goals">Add today's goals <span aria-hidden="true">↗</span></Link></div>}
              {todayGoals.length > 5 && <p className="muted-copy">And {todayGoals.length - 5} more goals in your daily list.</p>}
            </section>

            <section className="panel activity-panel" aria-labelledby="activity-title">
              <div className="panel-heading"><div><p className="eyebrow">LATEST UPDATES</p><h2 id="activity-title">Recent activity</h2></div></div>
              <p className="muted-copy">Recent record updates and recorded project progress changes.</p>
              {summary.recentActivity.length ? (
                <ul className="activity-list">
                  {summary.recentActivity.map((item) => (
                    <li key={`${item.type}-${item.id}`}>
                      <span className="activity-marker" />
                      <div><strong>{item.title}</strong><span>{activityLabels[item.type] ?? item.type} · {item.status}</span></div>
                      <time dateTime={item.updatedAt}>{formatDate(item.localDate)}</time>
                    </li>
                  ))}
                </ul>
              ) : <div className="panel-empty"><p>Your saved activity will appear here.</p><Link className="inline-link" to="/dsa-tracker">Start tracking <span aria-hidden="true">↗</span></Link></div>}
              <Link className="panel-footer-link" to="/analytics">Open preparation analytics <span aria-hidden="true">→</span></Link>
            </section>
          </div>

          <div className="dashboard-panels advanced-dashboard-panels">
            <section className="panel" aria-labelledby="streak-title">
              <div className="panel-heading"><div><p className="eyebrow">CONSISTENCY</p><h2 id="streak-title">Activity history</h2></div></div>
              <p className="muted-copy">A day counts once when you solve or attempt a DSA problem, complete a goal, update project progress, or submit an application.</p>
              <div className="activity-calendar" aria-label="Activity for the last 30 days">
                {summary.streak.calendar.map((day) => (
                  <span
                    aria-label={`${day.date}: ${day.active ? 'active' : 'no tracked activity'}`}
                    className={day.active ? 'activity-day is-active' : 'activity-day'}
                    key={day.date}
                    title={`${day.date}${day.active ? ' · active' : ''}`}
                  />
                ))}
              </div>
              <p className="muted-copy">Longest streak: {summary.streak.longest} days · Active days: {summary.streak.totalActiveDays}</p>
            </section>

            <section className="panel" aria-labelledby="focus-title">
              <div className="panel-heading"><div><p className="eyebrow">NEXT BEST ACTIONS</p><h2 id="focus-title">Preparation focus</h2></div></div>
              <h3 className="subsection-title">Topics to review</h3>
              {summary.dsa.weakTopics.length ? (
                <ul className="compact-list">
                  {summary.dsa.weakTopics.map((topic) => <li key={topic.label}><span>{topic.label}</span><strong>{topic.solvedPercentage}% solved · {topic.total} tracked</strong></li>)}
                </ul>
              ) : <p className="panel-empty">No weak topics identified yet. A topic needs at least three tracked problems and a solve rate below 50%.</p>}
            </section>

            <section className="panel" aria-labelledby="task-schedule-title">
              <div className="panel-heading"><div><p className="eyebrow">{summary.goalPriority?.available ? 'DAILY PRIORITIES' : 'DAILY TASKS'}</p><h2 id="task-schedule-title">Task schedule</h2></div><Link className="inline-link" to="/daily-goals">View goals <span aria-hidden="true">↗</span></Link></div>
              <h3 className="subsection-title">Overdue</h3>
              {summary.taskSchedule.overdue.length ? (
                <ul className="compact-list">
                  {summary.taskSchedule.overdue.slice(0, 3).map((goal) => <li key={goal.id}><span>{goal.title}</span><strong className="follow-up-overdue">{summary.goalPriority?.available ? goal.priority ?? 'Priority not recorded' : 'Priority unavailable'} · {formatDate(goal.date)}</strong></li>)}
                </ul>
              ) : <p className="panel-empty">No overdue goals.</p>}
              <h3 className="subsection-title">Due today</h3>
              {summary.taskSchedule.dueToday.length ? (
                <ul className="compact-list">
                  {summary.taskSchedule.dueToday.slice(0, 3).map((goal) => <li key={goal.id}><span>{goal.title}</span><strong>{summary.goalPriority?.available ? goal.priority ?? 'Priority not recorded' : 'Priority unavailable'} · {formatDate(goal.date)}</strong></li>)}
                </ul>
              ) : <p className="panel-empty">No goals due today.</p>}
              <h3 className="subsection-title">Upcoming · next {summary.taskSchedule.upcomingWindowDays} days</h3>
              {summary.taskSchedule.upcoming.length ? (
                <ul className="compact-list">
                  {summary.taskSchedule.upcoming.slice(0, 3).map((goal) => <li key={goal.id}><span>{goal.title}</span><strong>{summary.goalPriority?.available ? goal.priority ?? 'Priority not recorded' : 'Priority unavailable'} · {formatDate(goal.date)}</strong></li>)}
                </ul>
              ) : <p className="panel-empty">No upcoming goals in this window.</p>}
            </section>

            <section className="panel" aria-labelledby="followups-title">
              <div className="panel-heading"><div><p className="eyebrow">APPLICATION PIPELINE</p><h2 id="followups-title">Internship follow-ups</h2></div><Link className="inline-link" to="/internship-tracker">View all <span aria-hidden="true">↗</span></Link></div>
              {summary.internships.overdueFollowUps.length || summary.internships.dueTodayFollowUps.length || summary.internships.upcomingFollowUps.length ? (
                <ul className="compact-list">
                  {[
                    ...summary.internships.overdueFollowUps.map((item) => ({ ...item, followUpLabel: 'Overdue' })),
                    ...summary.internships.dueTodayFollowUps.map((item) => ({ ...item, followUpLabel: 'Due today' })),
                    ...summary.internships.upcomingFollowUps.map((item) => ({ ...item, followUpLabel: 'Upcoming' })),
                  ].slice(0, 6).map((application) => {
                    const overdue = application.followUpLabel === 'Overdue';
                    return <li className={overdue ? 'follow-up-overdue' : ''} key={application.id}><span>{application.company} · {application.role}</span><strong>{application.followUpLabel} · {formatDate(application.followUpDate)}</strong></li>;
                  })}
                </ul>
              ) : <p className="panel-empty">No overdue, due-today, or upcoming follow-ups in the next 14 days.</p>}
            </section>
          </div>
        </>
      )}
    </section>
  );
}
