import { dateOffset } from './dateUtils.js';
import { localDateForTimestamp } from './timeUtils.js';

export function calculateTrackedPreparationProgress(problems, goals, projects) {
  const total = problems.length + goals.length + projects.length;
  const completedEquivalent = problems.filter((problem) => problem.status === 'Solved').length
    + goals.filter((goal) => goal.completed).length
    + projects.reduce((sum, project) => sum + Number(project.progress ?? 0) / 100, 0);

  return {
    completedEquivalent: Number(completedEquivalent.toFixed(2)),
    total,
    percentage: total ? Math.round((completedEquivalent / total) * 100) : 0,
  };
}

export function buildActivitySummary({ date, timeZone, problems, goals, progressHistory, internships }) {
  const today = localDateForTimestamp(new Date(), timeZone);
  const effectiveDate = date < today ? date : today;
  const activityByDate = new Map();
  const addActivity = (activityDate, key) => {
    if (!activityDate) return;
    const activity = activityByDate.get(activityDate) ?? {
      date: activityDate,
      dsaSolved: 0,
      goalsCompleted: 0,
      projectUpdates: 0,
      applications: 0,
    };
    if (key) activity[key] += 1;
    activityByDate.set(activityDate, activity);
  };

  for (const problem of problems) {
    if (problem.status === 'Solved') addActivity(problem.date, 'dsaSolved');
    else if (problem.status === 'Attempted') addActivity(problem.date);
  }
  for (const goal of goals) {
    if (goal.completed) addActivity(goal.completedAt ? localDateForTimestamp(goal.completedAt, timeZone) : goal.date, 'goalsCompleted');
  }
  for (const update of progressHistory) {
    if (Number(update.newProgress) !== Number(update.previousProgress)) {
      addActivity(localDateForTimestamp(update.recordedAt, timeZone), 'projectUpdates');
    }
  }
  for (const application of internships) {
    if (application.status !== 'Interested') addActivity(application.applicationDate, 'applications');
  }

  const activeDates = [...activityByDate.keys()].filter((activeDate) => activeDate <= effectiveDate).sort();
  const activeDateSet = new Set(activeDates);
  let current = 0;
  let cursor = activeDateSet.has(effectiveDate) ? effectiveDate : dateOffset(effectiveDate, -1);
  while (activeDateSet.has(cursor)) {
    current += 1;
    cursor = dateOffset(cursor, -1);
  }

  let longest = 0;
  let run = 0;
  let previousDate = null;
  for (const activeDate of activeDates) {
    run = previousDate && dateOffset(previousDate, 1) === activeDate ? run + 1 : 1;
    longest = Math.max(longest, run);
    previousDate = activeDate;
  }

  const calendarStart = dateOffset(effectiveDate, -29);
  const calendar = Array.from({ length: 30 }, (_, index) => {
    const day = dateOffset(calendarStart, index);
    const activity = activityByDate.get(day);
    return {
      date: day,
      active: Boolean(activity),
      dsaSolved: activity?.dsaSolved ?? 0,
      goalsCompleted: activity?.goalsCompleted ?? 0,
      projectUpdates: activity?.projectUpdates ?? 0,
      applications: activity?.applications ?? 0,
    };
  });
  const weekly = calendar.slice(-7);
  const weeklyActiveDays = weekly.filter((day) => day.active).length;

  return {
    currentStreak: current,
    longestStreak: longest,
    totalActiveDays: activeDates.length,
    weeklyConsistency: {
      activeDays: weeklyActiveDays,
      totalDays: 7,
      percentage: Math.round((weeklyActiveDays / 7) * 100),
    },
    calendar,
    activeDates,
  };
}
