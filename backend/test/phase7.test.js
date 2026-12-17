import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createAnalyticsService } from '../src/services/analyticsService.js';
import { createDashboardService } from '../src/services/dashboardService.js';
import { InMemoryRepository } from '../src/repositories/InMemoryRepository.js';
import { createRecordService } from '../src/services/recordService.js';
import { buildActivitySummary } from '../src/utils/activitySummary.js';
import { classifyInternshipFollowUps } from '../src/utils/internshipFollowUps.js';
import { localDateForTimestamp, periodRange } from '../src/utils/timeUtils.js';
import { dateOffset } from '../src/utils/dateUtils.js';
import { HttpError } from '../src/utils/HttpError.js';

function createRecordServiceStub({
  problems = [],
  goals = [],
  projects = [],
  internships = [],
  history = [],
  historyAvailable = true,
  goalPriorityAvailable = true,
} = {}) {
  const collections = { problems, goals, projects, internships };
  return {
    async list(collection) {
      return collections[collection];
    },
    async getProjectProgressHistory() {
      return { items: history, available: historyAvailable };
    },
    async getFieldAvailability(collection, fields) {
      return Object.fromEntries(fields.map((field) => [field, field === 'priority' ? goalPriorityAvailable : true]));
    },
  };
}

test('activity summary deduplicates dates and excludes future activity and baseline snapshots', () => {
  const summary = buildActivitySummary({
    date: '2026-03-10',
    timeZone: 'UTC',
    problems: [
      { date: '2026-03-10', status: 'Solved' },
      { date: '2026-03-10', status: 'Attempted' },
      { date: '2026-03-11', status: 'Solved' },
    ],
    goals: [{ completed: true, completedAt: '2026-03-09T12:00:00.000Z', date: '2026-03-09' }],
    progressHistory: [
      { previousProgress: 20, newProgress: 20, recordedAt: '2026-03-10T08:00:00.000Z' },
      { previousProgress: 20, newProgress: 30, recordedAt: '2026-03-10T09:00:00.000Z' },
    ],
    internships: [{ status: 'Applied', applicationDate: '2026-03-11' }],
  });

  assert.equal(summary.currentStreak, 2);
  assert.equal(summary.totalActiveDays, 2);
  assert.equal(summary.weeklyConsistency.activeDays, 2);
  assert.equal(summary.calendar.at(-1).active, true);
  assert.equal(summary.calendar.at(-1).projectUpdates, 1);
  assert.equal(summary.calendar.some((day) => day.date === '2026-03-11'), false);
});

test('report periods use Monday weeks and exact calendar-month lengths', () => {
  assert.deepEqual(periodRange('weekly', '2026-03-10'), {
    start: '2026-03-09',
    end: '2026-03-16',
    days: 7,
  });
  assert.deepEqual(periodRange('monthly', '2024-02-15'), {
    start: '2024-02-01',
    end: '2024-03-01',
    days: 29,
  });
});

test('DSA activity ends at today even when the requested date is in the future', async () => {
  const today = localDateForTimestamp(new Date(), 'UTC');
  const tomorrow = dateOffset(today, 1);
  const analytics = createAnalyticsService(createRecordServiceStub({
    problems: [{ date: tomorrow, status: 'Solved' }],
  }), {});
  const result = await analytics.getDsa(tomorrow, 'UTC');

  assert.equal(result.activity.days.length, 30);
  assert.equal(result.activity.days.at(-1).date, today);
  assert.equal(result.activity.days.some((day) => day.date === tomorrow), false);
});

test('follow-up classification separates overdue, due-today, upcoming, and terminal applications', () => {
  const followUps = classifyInternshipFollowUps([
    { id: 'old', status: 'Applied', followUpDate: '2026-03-09' },
    { id: 'today', status: 'Interview', followUpDate: '2026-03-10' },
    { id: 'soon', status: 'Assessment', followUpDate: '2026-03-24' },
    { id: 'late-window', status: 'Applied', followUpDate: '2026-03-25' },
    { id: 'selected', status: 'Selected', followUpDate: '2026-03-10' },
    { id: 'rejected', status: 'Rejected', followUpDate: '2026-03-09' },
  ], '2026-03-10');

  assert.deepEqual(followUps.overdue.map((item) => item.id), ['old']);
  assert.deepEqual(followUps.dueToday.map((item) => item.id), ['today']);
  assert.deepEqual(followUps.upcoming.map((item) => item.id), ['soon']);
});

test('dashboard task schedule separates overdue, due-today, and seven-day upcoming goals', async () => {
  const service = createDashboardService(createRecordServiceStub({
    historyAvailable: false,
    goals: [
      { id: 'overdue', title: 'Overdue', date: '2026-03-09', priority: 'High', completed: false, updatedAt: '2026-03-10T08:00:00.000Z' },
      { id: 'today', title: 'Today', date: '2026-03-10', priority: 'Medium', completed: false, updatedAt: '2026-03-10T09:00:00.000Z' },
      { id: 'upcoming', title: 'Upcoming', date: '2026-03-17', priority: 'Low', completed: false, updatedAt: '2026-03-10T10:00:00.000Z' },
      { id: 'outside', title: 'Outside', date: '2026-03-18', priority: 'High', completed: false, updatedAt: '2026-03-10T11:00:00.000Z' },
      { id: 'completed', title: 'Completed', date: '2026-03-10', priority: 'High', completed: true, updatedAt: '2026-03-10T12:00:00.000Z' },
    ],
  }));
  const summary = await service.getSummary('2026-03-10', 'UTC');

  assert.deepEqual(summary.taskSchedule.overdue.map((goal) => goal.id), ['overdue']);
  assert.deepEqual(summary.taskSchedule.dueToday.map((goal) => goal.id), ['today']);
  assert.deepEqual(summary.taskSchedule.upcoming.map((goal) => goal.id), ['upcoming']);
  assert.equal(summary.taskSchedule.upcomingWindowDays, 7);
  assert.equal(summary.projectProgressHistory.available, false);
});

test('dashboard does not invent a Medium priority when the database column is unavailable', async () => {
  const service = createDashboardService(createRecordServiceStub({
    goalPriorityAvailable: false,
    goals: [{
      id: 'unprioritized',
      title: 'Review arrays',
      date: '2026-03-10',
      completed: false,
      updatedAt: '2026-03-10T09:00:00.000Z',
    }],
  }));
  const summary = await service.getSummary('2026-03-10', 'UTC');

  assert.equal(summary.goalPriority.available, false);
  assert.match(summary.goalPriority.message, /no default priority is being shown as saved/);
  assert.equal(Object.hasOwn(summary.pendingPriorities[0], 'priority'), false);
});

test('goal priority sorting keeps High before Medium and Low', () => {
  const repository = new InMemoryRepository();
  for (const priority of ['Low', 'Medium', 'High']) {
    repository.insert({ title: priority, priority });
  }

  assert.deepEqual(repository.list({ sortBy: 'priority' }).map((goal) => goal.priority), ['High', 'Medium', 'Low']);
});

test('reports do not represent incomplete project history as zero progress', async () => {
  const analytics = createAnalyticsService(createRecordServiceStub({
    projects: [{ id: 'existing', name: 'Existing', progress: 40, createdAt: '2026-01-01T00:00:00.000Z' }],
    history: [],
  }), {});
  const report = await analytics.getReport('monthly', '2026-03-10', 'UTC');

  assert.equal(report.summary.projectProgressChange, null);
  assert.deepEqual(report.summary.projectProgressHistory, { available: true, complete: false });
  assert.equal(report.summary.trackedPreparationProgress.percentage, 40);
});

test('a same-day project baseline is not counted as a progress change or activity', async () => {
  const project = { id: 'new-project', name: 'New project', progress: 20, createdAt: '2026-03-10T10:00:00.000Z' };
  const analytics = createAnalyticsService(createRecordServiceStub({
    projects: [project],
    history: [{
      id: 'baseline',
      projectId: project.id,
      previousProgress: 20,
      newProgress: 20,
      recordedAt: project.createdAt,
    }],
  }), {});
  const report = await analytics.getReport('monthly', '2026-03-10', 'UTC');

  assert.equal(report.summary.projectProgressChange, 0);
  assert.deepEqual(report.summary.projectProgressHistory, { available: true, complete: true });
  assert.equal(report.summary.activeDays, 0);
});

test('missing Phase 7 progress-history schema is surfaced as unavailable, not swallowed', async () => {
  const repositories = {
    problems: new InMemoryRepository(),
    goals: new InMemoryRepository(),
    projects: new InMemoryRepository(),
    internships: new InMemoryRepository(),
  };
  repositories.projects.listProgressHistory = async () => {
    throw new HttpError(503, 'DATABASE_SCHEMA_UPDATE_REQUIRED', 'Apply the required migration.');
  };
  const recordService = createRecordService(repositories);

  assert.deepEqual(await recordService.getProjectProgressHistory(), { items: [], available: false });
});
