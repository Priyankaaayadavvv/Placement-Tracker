import { dateOffset, isDateOnly } from '../utils/dateUtils.js';
import { HttpError } from '../utils/HttpError.js';
import { buildActivitySummary, calculateTrackedPreparationProgress } from '../utils/activitySummary.js';
import { classifyInternshipFollowUps } from '../utils/internshipFollowUps.js';
import { localDateForTimestamp, periodRange, resolveTimeZone } from '../utils/timeUtils.js';

const difficultyValues = ['Easy', 'Medium', 'Hard'];
const internshipStatuses = ['Interested', 'Applied', 'Assessment', 'Interview', 'Selected', 'Rejected', 'Withdrawn'];

function isWithinRange(value, { start, end }) {
  return value >= start && value < end;
}

function completedGoalDate(goal, timeZone) {
  return goal.completedAt ? localDateForTimestamp(goal.completedAt, timeZone) : goal.date;
}

function hasCompleteProjectProgressHistory(projects, progressHistory, range, timeZone) {
  for (const project of projects) {
    const createdDate = localDateForTimestamp(project.createdAt, timeZone);
    if (!createdDate) return false;
    if (createdDate >= range.end) continue;

    const history = progressHistory
      .filter((item) => item.projectId === project.id)
      .sort((left, right) => left.recordedAt.localeCompare(right.recordedAt));
    const first = history[0];
    if (!first) return false;

    const firstDate = localDateForTimestamp(first.recordedAt, timeZone);
    const isBaseline = Number(first.previousProgress) === Number(first.newProgress)
      && firstDate === createdDate;
    if (!isBaseline && firstDate >= range.start) return false;
  }
  return true;
}

export function createAnalyticsService(recordService, dashboardService) {
  async function loadCollections({ includeProjects = true } = {}) {
    const [problems, goals, projects, internships, progressHistory, goalPriorityFields] = await Promise.all([
      recordService.list('problems', {}),
      recordService.list('goals', {}),
      includeProjects ? recordService.list('projects', {}) : Promise.resolve([]),
      recordService.list('internships', {}),
      recordService.getProjectProgressHistory(),
      recordService.getFieldAvailability('goals', ['priority']),
    ]);
    return {
      problems,
      goals,
      projects,
      internships,
      progressHistory: progressHistory.items,
      projectProgressHistoryAvailable: progressHistory.available,
      goalPriorityAvailable: goalPriorityFields.priority,
    };
  }

  async function getGoalsAnalytics(date, existingGoals) {
    if (!isDateOnly(date)) throw new HttpError(400, 'INVALID_QUERY', 'date must use YYYY-MM-DD format.');
    const goals = existingGoals ?? await recordService.list('goals', {});
    const daily = Array.from({ length: 7 }, (_, index) => {
      const day = dateOffset(date, index - 6);
      const dayGoals = goals.filter((goal) => goal.date === day);
      const completed = dayGoals.filter((goal) => goal.completed).length;
      return {
        date: day,
        total: dayGoals.length,
        completed,
        pending: dayGoals.length - completed,
        completionPercentage: dayGoals.length ? Math.round((completed / dayGoals.length) * 100) : 0,
      };
    });
    return {
      date,
      daily,
      totals: daily.reduce(
        (result, day) => ({ total: result.total + day.total, completed: result.completed + day.completed }),
        { total: 0, completed: 0 },
      ),
    };
  }

  async function getDsaAnalytics(date = new Date().toISOString().slice(0, 10), timeZone = 'UTC', existingProblems) {
    if (!isDateOnly(date)) throw new HttpError(400, 'INVALID_QUERY', 'date must use YYYY-MM-DD format.');
    const timeZoneId = resolveTimeZone(timeZone);
    const problems = existingProblems ?? await recordService.list('problems', {});
    const group = (key) => {
      const groups = new Map();
      problems.forEach((problem) => {
        const label = problem[key];
        const current = groups.get(label) ?? { label, total: 0, solved: 0, attempted: 0, pending: 0 };
        current.total += 1;
        current[problem.status.toLocaleLowerCase()] += 1;
        groups.set(label, current);
      });
      return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label));
    };
    const byTopic = group('topic').map((topic) => ({
      ...topic,
      solvedPercentage: topic.total ? Math.round((topic.solved / topic.total) * 100) : 0,
    }));
    const solved = problems.filter((problem) => problem.status === 'Solved').length;
    const today = localDateForTimestamp(new Date(), timeZoneId);
    const activityEnd = date < today ? date : today;
    const start = dateOffset(activityEnd, -29);
    const activityByDate = new Map();
    for (let index = 0; index < 30; index += 1) {
      const activityDate = dateOffset(start, index);
      if (activityDate <= activityEnd) {
        activityByDate.set(activityDate, { date: activityDate, solved: 0, attempted: 0 });
      }
    }
    for (const problem of problems) {
      const activity = activityByDate.get(problem.date);
      if (activity && (problem.status === 'Solved' || problem.status === 'Attempted')) {
        activity[problem.status.toLocaleLowerCase()] += 1;
      }
    }

    return {
      total: problems.length,
      solved,
      attempted: problems.filter((problem) => problem.status === 'Attempted').length,
      pending: problems.filter((problem) => problem.status === 'Pending').length,
      solvedPercentage: problems.length ? Math.round((solved / problems.length) * 100) : 0,
      byTopic,
      weakTopics: byTopic.filter((topic) => topic.total >= 3 && topic.solvedPercentage < 50),
      byDifficulty: difficultyValues.map((difficulty) => {
        const matching = problems.filter((problem) => problem.difficulty === difficulty);
        const countSolved = matching.filter((problem) => problem.status === 'Solved').length;
        return {
          difficulty,
          total: matching.length,
          solved: countSolved,
          attempted: matching.filter((problem) => problem.status === 'Attempted').length,
          pending: matching.filter((problem) => problem.status === 'Pending').length,
          solvedPercentage: matching.length ? Math.round((countSolved / matching.length) * 100) : 0,
        };
      }),
      activity: {
        timeZone: timeZoneId,
        days: [...activityByDate.values()],
      },
    };
  }

  async function getInternshipAnalytics(date = new Date().toISOString().slice(0, 10), existingInternships) {
    if (!isDateOnly(date)) throw new HttpError(400, 'INVALID_QUERY', 'date must use YYYY-MM-DD format.');
    const internships = existingInternships ?? await recordService.list('internships', {});
    const followUps = classifyInternshipFollowUps(internships, date);
    return {
      total: internships.length,
      byStatus: internshipStatuses.map((status) => ({ status, count: internships.filter((item) => item.status === status).length })),
      filterOptions: {
        company: [...new Set(internships.map((item) => item.company))].sort((a, b) => a.localeCompare(b)),
        role: [...new Set(internships.map((item) => item.role))].sort((a, b) => a.localeCompare(b)),
        location: [...new Set(internships.map((item) => item.location).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
        workMode: [...new Set(internships.map((item) => item.workMode).filter(Boolean))].sort((a, b) => a.localeCompare(b)),
      },
      overdueFollowUps: followUps.overdue,
      dueTodayFollowUps: followUps.dueToday,
      upcomingFollowUps: followUps.upcoming,
    };
  }

  async function getReport(period, date, timeZone = 'UTC', existingCollections) {
    const timeZoneId = resolveTimeZone(timeZone);
    const today = localDateForTimestamp(new Date(), timeZoneId);
    const asOfDate = date < today ? date : today;
    const range = periodRange(period, date);
    const previousRange = periodRange(period, dateOffset(range.start, -1));
    if (period === 'monthly') {
      const previousStartDate = new Date(`${range.start}T00:00:00.000Z`);
      previousStartDate.setUTCMonth(previousStartDate.getUTCMonth() - 1);
      previousRange.start = previousStartDate.toISOString().slice(0, 10);
      previousRange.end = range.start;
      previousRange.days = Math.round(
        (Date.parse(`${previousRange.end}T00:00:00.000Z`) - Date.parse(`${previousRange.start}T00:00:00.000Z`)) / 86400000,
      );
    }

    const collections = existingCollections ?? await loadCollections();
    const {
      problems,
      goals,
      projects,
      internships,
      progressHistory,
      projectProgressHistoryAvailable = true,
    } = collections;
    const summarize = (currentRange) => {
      const asOfEnd = dateOffset(asOfDate, 1);
      const asOfRange = { ...currentRange, end: asOfEnd < currentRange.end ? asOfEnd : currentRange.end };
      const rangeProblems = problems.filter((problem) => (
        problem.date <= asOfDate && isWithinRange(problem.date, currentRange)
      ));
      const rangeGoals = goals.filter((goal) => isWithinRange(goal.date, currentRange));
      const rangeProjects = progressHistory.filter((item) => (
        Number(item.newProgress) !== Number(item.previousProgress)
        && localDateForTimestamp(item.recordedAt, timeZoneId) <= asOfDate
        && isWithinRange(localDateForTimestamp(item.recordedAt, timeZoneId), currentRange)
      ));
      const projectProgressHistoryComplete = projectProgressHistoryAvailable
        && hasCompleteProjectProgressHistory(projects, progressHistory, asOfRange, timeZoneId);
      const rangeInternships = internships.filter((item) =>
        item.status !== 'Interested'
        && item.applicationDate <= asOfDate
        && isWithinRange(item.applicationDate, currentRange));
      const activity = buildActivitySummary({ date: asOfDate, timeZone: timeZoneId, problems, goals, progressHistory, internships });
      const activeDays = activity.activeDates.filter((activeDate) => (
        activeDate <= asOfDate && isWithinRange(activeDate, currentRange)
      )).length;
      const completedGoals = rangeGoals.filter((goal) => (
        goal.completed && completedGoalDate(goal, timeZoneId) <= asOfDate
      )).length;
      return {
        dsaSolved: rangeProblems.filter((problem) => problem.status === 'Solved').length,
        goalsCompleted: completedGoals,
        goalsTotal: rangeGoals.length,
        goalsCompletionPercentage: rangeGoals.length ? Math.round((completedGoals / rangeGoals.length) * 100) : 0,
        projectProgressChange: projectProgressHistoryComplete
          ? rangeProjects.reduce((total, item) => total + Number(item.newProgress) - Number(item.previousProgress), 0)
          : null,
        projectProgressHistory: {
          available: projectProgressHistoryAvailable,
          complete: projectProgressHistoryComplete,
        },
        trackedPreparationProgress: calculateTrackedPreparationProgress(problems, goals, projects),
        internshipApplications: rangeInternships.length,
        activeDays,
        consistencyPercentage: Math.round((activeDays / currentRange.days) * 100),
        topicProgress: period === 'monthly' ? summarizeGroups(rangeProblems, 'topic') : undefined,
        difficultyProgress: period === 'monthly' ? summarizeGroups(rangeProblems, 'difficulty') : undefined,
        internshipByStatus: period === 'monthly'
          ? internshipStatuses.map((status) => ({ status, count: rangeInternships.filter((item) => item.status === status).length }))
          : undefined,
      };
    };
    const current = summarize(range);
    const previous = summarize(previousRange);
    const hasPreviousData = problems.some((item) => item.date <= asOfDate && isWithinRange(item.date, previousRange))
      || goals.some((item) => (item.date <= asOfDate && isWithinRange(item.date, previousRange))
        || (item.completed
          && completedGoalDate(item, timeZoneId) <= asOfDate
          && isWithinRange(completedGoalDate(item, timeZoneId), previousRange)))
      || internships.some((item) => item.status !== 'Interested'
        && item.applicationDate <= asOfDate
        && isWithinRange(item.applicationDate, previousRange))
      || progressHistory.some((item) => (
        Number(item.newProgress) !== Number(item.previousProgress)
        &&
        localDateForTimestamp(item.recordedAt, timeZoneId) <= asOfDate
        && isWithinRange(localDateForTimestamp(item.recordedAt, timeZoneId), previousRange)
      ));
    const comparison = hasPreviousData
      ? {
          previous,
          changes: {
            dsaSolved: current.dsaSolved - previous.dsaSolved,
            goalsCompleted: current.goalsCompleted - previous.goalsCompleted,
            projectProgressChange: current.projectProgressChange === null || previous.projectProgressChange === null
              ? null
              : current.projectProgressChange - previous.projectProgressChange,
            internshipApplications: current.internshipApplications - previous.internshipApplications,
            activeDays: current.activeDays - previous.activeDays,
          },
        }
      : null;
    return {
      period,
      date,
      asOf: asOfDate,
      timeZone: timeZoneId,
      range: { ...range, end: dateOffset(range.end, -1), endExclusive: range.end },
      summary: current,
      comparison,
    };
  }

  async function getOverview(date, timeZone = 'UTC') {
    const timeZoneId = resolveTimeZone(timeZone);
    if (!isDateOnly(date)) throw new HttpError(400, 'INVALID_QUERY', 'date must use YYYY-MM-DD format.');
    const collections = await loadCollections();
    const [dashboard, dsa, goals, internships, weeklyReport, monthlyReport] = await Promise.all([
      dashboardService.getSummary(date, timeZoneId, collections),
      getDsaAnalytics(date, timeZoneId, collections.problems),
      getGoalsAnalytics(date, collections.goals),
      getInternshipAnalytics(date, collections.internships),
      getReport('weekly', date, timeZoneId, collections),
      getReport('monthly', date, timeZoneId, collections),
    ]);
    return {
      dashboard,
      dsa,
      goals,
      internships,
      projects: collections.projects.map(({ id, name, status, progress }) => ({ id, name, status, progress })),
      weeklyReport,
      monthlyReport,
    };
  }

  return {
    getOverview,
    getDsa: getDsaAnalytics,
    getGoals: getGoalsAnalytics,
    getInternships: getInternshipAnalytics,
    getReport,
  };
}

function summarizeGroups(records, key) {
  const grouped = new Map();
  for (const record of records) {
    const label = record[key];
    const group = grouped.get(label) ?? { label, total: 0, solved: 0 };
    group.total += 1;
    if (record.status === 'Solved') group.solved += 1;
    grouped.set(label, group);
  }
  return [...grouped.values()]
    .map((group) => ({ ...group, solvedPercentage: Math.round((group.solved / group.total) * 100) }))
    .sort((left, right) => left.label.localeCompare(right.label));
}
