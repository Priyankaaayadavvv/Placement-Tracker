import { dayOffset, localDateString } from './dateUtils.js';

export function completionForDate(goals, date) {
  const dailyGoals = goals.filter((goal) => goal.date === date);
  const completed = dailyGoals.filter((goal) => goal.completed).length;
  return { total: dailyGoals.length, completed, percentage: dailyGoals.length ? Math.round((completed / dailyGoals.length) * 100) : 0 };
}

export function preparationStreak(goals, today = localDateString()) {
  const activeDays = new Set(goals.filter((goal) => goal.completed).map((goal) => goal.completedAt ? localDateString(new Date(goal.completedAt)) : goal.date));
  let cursor = activeDays.has(today) ? today : dayOffset(new Date(`${today}T00:00:00`), -1);
  let streak = 0;
  while (activeDays.has(cursor)) {
    streak += 1;
    cursor = dayOffset(new Date(`${cursor}T00:00:00`), -1);
  }
  return streak;
}

export function recentActivity(records) {
  return [
    ...records.problems.map((record) => ({ id: record.id, kind: 'DSA problem', title: record.name, detail: record.status, at: record.updatedAt })),
    ...records.goals.map((record) => ({ id: record.id, kind: 'Daily goal', title: record.title, detail: record.completed ? 'Completed' : 'Updated', at: record.completedAt || record.updatedAt })),
    ...records.projects.map((record) => ({ id: record.id, kind: 'Project', title: record.name, detail: record.status, at: record.updatedAt })),
    ...records.internships.map((record) => ({ id: record.id, kind: 'Application', title: `${record.company} · ${record.role}`, detail: record.status, at: record.updatedAt })),
  ].filter((item) => item.at).sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 6);
}

export function weeklyGoalHistory(goals) {
  return Array.from({ length: 7 }, (_, index) => {
    const date = dayOffset(new Date(), index - 6);
    return { date, label: new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(new Date(`${date}T00:00:00`)), ...completionForDate(goals, date) };
  });
}

export function topicBreakdown(problems) {
  const topics = new Map();
  problems.forEach((problem) => {
    const topic = problem.topic || 'Uncategorized';
    const current = topics.get(topic) ?? { topic, total: 0, solved: 0 };
    current.total += 1;
    if (problem.status === 'Solved') current.solved += 1;
    topics.set(topic, current);
  });
  return [...topics.values()].sort((a, b) => b.total - a.total);
}