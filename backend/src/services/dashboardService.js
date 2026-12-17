import { dateOffset, isDateOnly } from '../utils/dateUtils.js';
import { HttpError } from '../utils/HttpError.js';
import { buildActivitySummary, calculateTrackedPreparationProgress } from '../utils/activitySummary.js';
import { classifyInternshipFollowUps } from '../utils/internshipFollowUps.js';
import { localDateForTimestamp, resolveTimeZone } from '../utils/timeUtils.js';

const internshipStatuses = ['Interested', 'Applied', 'Assessment', 'Interview', 'Selected', 'Rejected', 'Withdrawn'];
const priorityOrder = { High: 0, Medium: 1, Low: 2 };
const upcomingTaskWindowDays = 7;

export function createDashboardService(recordService) {
  return {
    async getSummary(date = new Date().toISOString().slice(0, 10), timeZone = 'UTC', collections) {
      if (!isDateOnly(date)) throw new HttpError(400, 'INVALID_QUERY', 'date must use YYYY-MM-DD format.');
      const timeZoneId = resolveTimeZone(timeZone);
      let source = collections;
      if (!source) {
        const [loadedProblems, loadedGoals, loadedProjects, loadedInternships, loadedProgressHistory, goalPriorityFields] = await Promise.all([
          recordService.list('problems', {}),
          recordService.list('goals', {}),
          recordService.list('projects', {}),
          recordService.list('internships', {}),
          recordService.getProjectProgressHistory(),
          recordService.getFieldAvailability('goals', ['priority']),
        ]);
        source = {
          problems: loadedProblems,
          goals: loadedGoals,
          projects: loadedProjects,
          internships: loadedInternships,
          progressHistory: loadedProgressHistory.items,
          projectProgressHistoryAvailable: loadedProgressHistory.available,
          goalPriorityAvailable: goalPriorityFields.priority,
        };
      }
      const { problems, goals, projects, internships, progressHistory } = source;
      const projectProgressHistoryAvailable = source.projectProgressHistoryAvailable ?? true;
      const goalPriorityAvailable = source.goalPriorityAvailable ?? true;
      const todaysGoals = goals.filter((goal) => goal.date === date);
      const completedGoals = todaysGoals.filter((goal) => goal.completed).length;
      const trackedProgress = calculateTrackedPreparationProgress(problems, goals, projects);
      const activity = buildActivitySummary({ date, timeZone: timeZoneId, problems, goals, progressHistory, internships });
      const topicGroups = new Map();
      for (const problem of problems) {
        const topic = topicGroups.get(problem.topic) ?? { label: problem.topic, total: 0, solved: 0 };
        topic.total += 1;
        if (problem.status === 'Solved') topic.solved += 1;
        topicGroups.set(problem.topic, topic);
      }
      const weakTopics = [...topicGroups.values()]
        .map((topic) => ({ ...topic, solvedPercentage: Math.round((topic.solved / topic.total) * 100) }))
        .filter((topic) => topic.total >= 3 && topic.solvedPercentage < 50)
        .sort((left, right) => left.solvedPercentage - right.solvedPercentage || right.total - left.total)
        .slice(0, 5);

      const followUps = classifyInternshipFollowUps(internships, date);
      const comparePriorities = (left, right) => {
        const overdueOrder = Number(right.date < date) - Number(left.date < date);
        const priorityDifference = goalPriorityAvailable && left.priority && right.priority
          ? priorityOrder[left.priority] - priorityOrder[right.priority]
          : 0;
        return overdueOrder
          || priorityDifference
          || left.date.localeCompare(right.date);
      };
      const pendingPriorities = goals.filter((goal) => !goal.completed).sort(comparePriorities).slice(0, 5);
      const dueTodayTasks = goals
        .filter((goal) => !goal.completed && goal.date === date)
        .sort(comparePriorities);
      const overdueTasks = goals
        .filter((goal) => !goal.completed && goal.date < date)
        .sort(comparePriorities);
      const upcomingTasks = goals
        .filter((goal) => !goal.completed && goal.date > date && goal.date <= dateOffset(date, upcomingTaskWindowDays))
        .sort((left, right) => left.date.localeCompare(right.date) || comparePriorities(left, right));
      const projectNames = new Map(projects.map((project) => [project.id, project.name]));

      const recentActivity = [
        ...problems.map((record) => ({ id: record.id, type: 'dsa', title: record.name, status: record.status, updatedAt: record.updatedAt })),
        ...goals.map((record) => ({ id: record.id, type: 'goal', title: record.title, status: record.completed ? 'Completed' : 'Pending', updatedAt: record.updatedAt })),
        ...projects.map((record) => ({ id: record.id, type: 'project', title: record.name, status: record.status, updatedAt: record.updatedAt })),
        ...internships.map((record) => ({ id: record.id, type: 'internship', title: `${record.company} - ${record.role}`, status: record.status, updatedAt: record.updatedAt })),
        ...progressHistory
          .filter((item) => Number(item.newProgress) !== Number(item.previousProgress))
          .map((item) => ({
            id: item.id,
            type: 'projectProgress',
            title: projectNames.get(item.projectId) ?? 'Project',
            status: `${item.previousProgress}% → ${item.newProgress}%`,
            updatedAt: item.recordedAt,
          })),
      ].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 8);

      return {
        date,
        timeZone: timeZoneId,
        dsa: {
          total: problems.length,
          solved: problems.filter((problem) => problem.status === 'Solved').length,
          attempted: problems.filter((problem) => problem.status === 'Attempted').length,
          pending: problems.filter((problem) => problem.status === 'Pending').length,
          weakTopics,
        },
        goals: {
          total: todaysGoals.length,
          completed: completedGoals,
          pending: todaysGoals.length - completedGoals,
          completionPercentage: todaysGoals.length ? Math.round((completedGoals / todaysGoals.length) * 100) : 0,
        },
        projects: {
          total: projects.length,
          active: projects.filter((project) => project.status !== 'Completed').length,
          completed: projects.filter((project) => project.status === 'Completed').length,
        },
        trackedPreparationProgress: trackedProgress,
        internships: {
          total: internships.length,
          applied: internships.filter((item) => item.status !== 'Interested').length,
          byStatus: Object.fromEntries(internshipStatuses.map((status) => [status, internships.filter((item) => item.status === status).length])),
          overdueFollowUps: followUps.overdue,
          dueTodayFollowUps: followUps.dueToday,
          upcomingFollowUps: followUps.upcoming,
        },
        projectProgressHistory: {
          available: projectProgressHistoryAvailable,
          message: projectProgressHistoryAvailable
            ? ''
            : 'Project progress history has not been recorded. Current project progress remains available, but past changes cannot be reconstructed.',
        },
        goalPriority: {
          available: goalPriorityAvailable,
          message: goalPriorityAvailable
            ? ''
            : 'Goal priority is unavailable because the Phase 7 priority column is not present; no default priority is being shown as saved.',
        },
        preparationStreak: activity.currentStreak,
        streak: {
          current: activity.currentStreak,
          longest: activity.longestStreak,
          totalActiveDays: activity.totalActiveDays,
          weeklyConsistency: activity.weeklyConsistency,
          calendar: activity.calendar,
        },
        pendingPriorities,
        taskSchedule: {
          overdue: overdueTasks.slice(0, 5),
          dueToday: dueTodayTasks.slice(0, 5),
          upcoming: upcomingTasks.slice(0, 5),
          upcomingWindowDays: upcomingTaskWindowDays,
        },
        recentActivity: recentActivity.map((item) => ({
          ...item,
          localDate: localDateForTimestamp(item.updatedAt, timeZoneId),
        })),
      };
    },
  };
}
