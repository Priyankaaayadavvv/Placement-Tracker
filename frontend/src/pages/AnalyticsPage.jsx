import { useEffect, useState } from 'react';
import { api } from '../services/api.js';
import { localDateString } from '../utils/dateUtils.js';
import { downloadCsv } from '../utils/csvExport.js';

function BarChart({ items, labelKey, valueKey, emptyText, tone = 'green' }) {
  const maximum = Math.max(1, ...items.map((item) => Number(item[valueKey]) || 0));
  if (!items.length) return <p className="chart-empty">{emptyText}</p>;
  return (
    <div className="bar-chart">
      {items.map((item) => {
        const value = Number(item[valueKey]) || 0;
        const percentage = Math.round((value / maximum) * 100);
        return <div className="bar-row" key={item[labelKey]}><span className="bar-label">{item[labelKey]}</span><div className="bar-track"><span className={`bar-fill ${tone}`} style={{ width: `${percentage}%` }} /></div><strong className="bar-value">{value}</strong></div>;
      })}
    </div>
  );
}

function ProgressChart({ items, labelKey, emptyText }) {
  if (!items.length) return <p className="chart-empty">{emptyText}</p>;
  return (
    <div className="bar-chart">
      {items.map((item) => {
        const percentage = item.total ? Math.round((item.solved / item.total) * 100) : 0;
        return <div className="bar-row" key={item[labelKey]}><span className="bar-label">{item[labelKey]}</span><div aria-label={`${percentage}% solved`} className="bar-track"><span className="bar-fill" style={{ width: `${percentage}%` }} /></div><strong className="bar-value">{item.solved}/{item.total}</strong></div>;
      })}
    </div>
  );
}

function ChartPanel({ title, eyebrow, children, className = '' }) {
  return <section className={`panel chart-panel ${className}`}><div className="panel-heading"><div><p className="eyebrow">{eyebrow}</p><h2>{title}</h2></div></div>{children}</section>;
}

function formatProjectProgressChange(report) {
  const change = report.summary.projectProgressChange;
  if (change === null) return 'Unavailable';
  return `${change > 0 ? '+' : ''}${change}%`;
}

function projectHistoryMessage(report) {
  if (!report.summary.projectProgressHistory.available) {
    return 'Historical project changes are unavailable because no project progress history was recorded. Current saved project values remain available; past changes cannot be reconstructed.';
  }
  if (!report.summary.projectProgressHistory.complete) {
    return 'Some project progress history for this period was not recorded, so the change is unavailable.';
  }
  return '';
}

export default function AnalyticsPage() {
  const [overview, setOverview] = useState(null);
  const [weeklyReport, setWeeklyReport] = useState(null);
  const [monthlyReport, setMonthlyReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function loadOverview() {
    setLoading(true);
    setError('');
    try {
      const date = localDateString();
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const nextOverview = await api.analytics.overview(date, timeZone);
      setOverview(nextOverview);
      setWeeklyReport(nextOverview.weeklyReport);
      setMonthlyReport(nextOverview.monthlyReport);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Analytics could not be loaded.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadOverview();
  }, []);

  if (loading) return <section className="analytics-page"><p className="loading-state" role="status">Loading analytics from your account…</p></section>;
  if (error || !overview) {
    return (
      <section className="analytics-page" aria-labelledby="page-title">
        <div className="page-heading-row"><div><p className="eyebrow">YOUR PREPARATION, IN PERSPECTIVE</p><h1 id="page-title">Analytics</h1></div></div>
        <p className="notice notice-error" role="alert">{error || 'Analytics are unavailable.'}</p>
        <button className="button button-secondary" onClick={() => { void loadOverview(); }} type="button">Try again</button>
      </section>
    );
  }

  const { dsa, goals, internships, projects, dashboard } = overview;
  const difficulty = dsa.byDifficulty.filter((item) => item.total);
  const weekly = goals.daily.map((day) => ({
    ...day,
    label: new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(new Date(`${day.date}T00:00:00`)),
  }));
  const todayCompletion = dashboard.goals.completionPercentage;
  const unsolved = dsa.total - dsa.solved;
  const projectProgress = projects;

  function exportReport() {
    const reportRows = [
      { metric: 'DSA problems solved', value: dsa.solved },
      { metric: 'DSA problems tracked', value: dsa.total },
      { metric: 'Daily goals completed this week', value: weeklyReport.summary.goalsCompleted },
      { metric: 'Weekly active days', value: `${weeklyReport.summary.activeDays}/${weeklyReport.range.days}` },
      { metric: 'Monthly goal completion', value: `${monthlyReport.summary.goalsCompletionPercentage}%` },
      { metric: 'Monthly project progress change', value: formatProjectProgressChange(monthlyReport) },
      { metric: 'Monthly internship applications', value: monthlyReport.summary.internshipApplications },
      { metric: 'Tracked preparation progress', value: `${dashboard.trackedPreparationProgress.percentage}%` },
      ...dsa.byTopic.map((topic) => ({ metric: `DSA topic: ${topic.label}`, value: `${topic.solved}/${topic.total} solved` })),
      ...dsa.byDifficulty.map((item) => ({ metric: `DSA difficulty: ${item.difficulty}`, value: `${item.solved}/${item.total} solved` })),
    ];
    downloadCsv('placement-progress-report.csv', reportRows, [
      { key: 'metric', label: 'Metric' },
      { key: 'value', label: 'Value' },
    ]);
  }

  return (
    <section className="analytics-page" aria-labelledby="page-title">
      <div className="page-heading-row">
        <div><p className="eyebrow">YOUR PREPARATION, IN PERSPECTIVE</p><h1 id="page-title">Analytics</h1><p className="page-description">Progress summaries from your account data.</p></div>
        <button className="button button-secondary" onClick={exportReport} type="button">Export progress report</button>
      </div>

      <div className="analytics-kpis">
        <div><span>PROBLEMS SOLVED</span><strong>{dsa.solved}<small> / {dsa.total}</small></strong></div>
        <div><span>GOALS TODAY</span><strong>{todayCompletion}<small>% complete</small></strong></div>
        <div><span>PREPARATION STREAK</span><strong>{dashboard.preparationStreak}<small> days</small></strong></div>
        <div><span>ACTIVE PROJECTS</span><strong>{dashboard.projects.active}<small> / {dashboard.projects.total}</small></strong></div>
      </div>

      <div className="analytics-grid">
        <ChartPanel eyebrow="DSA PRACTICE" title="Solved vs. not solved" className="chart-half">
          <div className="split-stats"><div><span className="legend-dot solved-dot" />Solved<strong>{dsa.solved}</strong></div><div><span className="legend-dot pending-dot" />Attempted or pending<strong>{unsolved}</strong></div></div>
          <div aria-label={`${dsa.solved} solved and ${unsolved} attempted or pending`} className="stacked-track"><span className="solved-fill" style={{ width: `${dsa.total ? (dsa.solved / dsa.total) * 100 : 0}%` }} /></div>
          {!dsa.total && <p className="chart-empty">Add DSA problems to see your solving progress.</p>}
        </ChartPanel>
        <ChartPanel eyebrow="DIFFICULTY" title="Problems by difficulty" className="chart-half">
          <ProgressChart emptyText="No difficulty data yet." items={difficulty} labelKey="difficulty" />
        </ChartPanel>
        <ChartPanel eyebrow="TOPIC BREAKDOWN" title="Solved by topic" className="chart-half">
          <ProgressChart emptyText="Add problems with topics to see a breakdown." items={dsa.byTopic} labelKey="label" />
        </ChartPanel>
        <ChartPanel eyebrow="FOCUSED REVIEW" title="Topics to review" className="chart-half">
          {dsa.weakTopics.length ? (
            <ul className="compact-list">
              {dsa.weakTopics.map((topic) => <li key={topic.label}><span>{topic.label}</span><strong>{topic.solvedPercentage}% solved · {topic.total} tracked</strong></li>)}
            </ul>
          ) : <p className="chart-empty">No weak topics identified yet. A topic needs at least three tracked problems and a solve rate below 50%.</p>}
        </ChartPanel>
        <ChartPanel eyebrow="DSA HISTORY" title="Problems solved or attempted · last 30 days" className="chart-half">
          <div className="activity-calendar analytics-activity-calendar" aria-label="DSA activity for the last 30 days">
            {dsa.activity.days.map((day) => <span aria-label={`${day.date}: ${day.solved} solved, ${day.attempted} attempted`} className={day.solved + day.attempted ? 'activity-day is-active' : 'activity-day'} key={day.date} title={`${day.date} · ${day.solved} solved · ${day.attempted} attempted`} />)}
          </div>
          {!dsa.activity.days.some((day) => day.solved + day.attempted) && <p className="chart-empty">Solve or attempt problems to build an activity history.</p>}
        </ChartPanel>
        <ChartPanel eyebrow="GOAL HISTORY" title="Daily completion · last 7 days" className="chart-half">
          <div className="weekly-bars">
            {weekly.map((day) => <div className="weekly-column" key={day.date}><span className="weekly-value">{day.total ? `${day.completionPercentage}%` : '—'}</span><div className="weekly-track"><span style={{ height: `${day.completionPercentage}%` }} /></div><span className="weekly-label">{day.label}</span></div>)}
          </div>
          {!weekly.some((day) => day.total) && <p className="chart-empty">Add dated goals to build your completion history.</p>}
        </ChartPanel>
        <ChartPanel eyebrow="PROJECTS" title="Current project progress" className="chart-half">
          {projectProgress.length ? <div className="project-analytics-list">{projectProgress.map((project) => <div key={project.id}><div><strong>{project.name}</strong><span>{project.progress}%</span></div><div className="progress-track"><span style={{ width: `${Math.min(100, Math.max(0, project.progress))}%` }} /></div></div>)}</div> : <p className="chart-empty">Add projects to see progress here.</p>}
          <p className="muted-copy">These values are current saved project records. Weekly and monthly changes are shown only when historical coverage is complete.</p>
        </ChartPanel>
        <ChartPanel eyebrow="APPLICATION PIPELINE" title="Internship status" className="chart-half">
          <BarChart emptyText="Add applications to see your pipeline." items={internships.byStatus.filter((item) => item.count)} labelKey="status" valueKey="count" tone="citrus" />
        </ChartPanel>
        <ChartPanel eyebrow="WEEKLY REPORT" title={`${weeklyReport.range.start} to ${weeklyReport.range.end}`} className="chart-half">
          <div className="report-summary">
            <div><span>DSA solved</span><strong>{weeklyReport.summary.dsaSolved}</strong></div>
            <div><span>Goals completed</span><strong>{weeklyReport.summary.goalsCompleted} / {weeklyReport.summary.goalsTotal}</strong></div>
            <div><span>Project progress change</span><strong>{formatProjectProgressChange(weeklyReport)}</strong></div>
            <div><span>Applications submitted</span><strong>{weeklyReport.summary.internshipApplications}</strong></div>
            <div><span>Consistency</span><strong>{weeklyReport.summary.activeDays} / {weeklyReport.range.days} days</strong></div>
            <div><span>Consistency rate</span><strong>{weeklyReport.summary.consistencyPercentage}%</strong></div>
            <div><span>Overall preparation · current</span><strong>{dashboard.trackedPreparationProgress.percentage}%</strong></div>
          </div>
          {projectHistoryMessage(weeklyReport) && <p className="muted-copy">{projectHistoryMessage(weeklyReport)}</p>}
          {weeklyReport.comparison && <p className="muted-copy">Compared with the previous week: {weeklyReport.comparison.changes.dsaSolved >= 0 ? '+' : ''}{weeklyReport.comparison.changes.dsaSolved} DSA solved, {weeklyReport.comparison.changes.activeDays >= 0 ? '+' : ''}{weeklyReport.comparison.changes.activeDays} active days.</p>}
        </ChartPanel>
        <ChartPanel eyebrow="MONTHLY REPORT" title={`${monthlyReport.range.start} to ${monthlyReport.range.end}`} className="chart-half">
          <div className="report-summary">
            <div><span>Goals completion</span><strong>{monthlyReport.summary.goalsCompletionPercentage}%</strong></div>
            <div><span>Project progress change</span><strong>{formatProjectProgressChange(monthlyReport)}</strong></div>
            <div><span>Applications submitted</span><strong>{monthlyReport.summary.internshipApplications}</strong></div>
            <div><span>Consistency</span><strong>{monthlyReport.summary.activeDays} / {monthlyReport.range.days} days</strong></div>
            <div><span>Overall preparation · current</span><strong>{dashboard.trackedPreparationProgress.percentage}%</strong></div>
          </div>
          {projectHistoryMessage(monthlyReport) && <p className="muted-copy">{projectHistoryMessage(monthlyReport)}</p>}
          <h3 className="subsection-title">Application status</h3>
          <BarChart emptyText="No internship applications submitted this month." items={monthlyReport.summary.internshipByStatus.filter((item) => item.count)} labelKey="status" valueKey="count" tone="citrus" />
          <h3 className="subsection-title">Topic progress</h3>
          <ProgressChart emptyText="No monthly DSA topic data yet." items={monthlyReport.summary.topicProgress} labelKey="label" />
          <h3 className="subsection-title">Difficulty progress</h3>
          <ProgressChart emptyText="No monthly DSA difficulty data yet." items={monthlyReport.summary.difficultyProgress} labelKey="label" />
          {monthlyReport.comparison && <p className="muted-copy">Compared with the previous month: {monthlyReport.comparison.changes.dsaSolved >= 0 ? '+' : ''}{monthlyReport.comparison.changes.dsaSolved} DSA solved and {monthlyReport.comparison.changes.internshipApplications >= 0 ? '+' : ''}{monthlyReport.comparison.changes.internshipApplications} applications.</p>}
        </ChartPanel>
      </div>
    </section>
  );
}
