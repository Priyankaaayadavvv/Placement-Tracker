import assert from 'node:assert/strict';
import { once } from 'node:events';
import { after, before, test } from 'node:test';
import { createApp } from '../src/app.js';
import { createInMemoryRepositoryFactory, createRepositories } from '../src/repositories/index.js';
import { HttpError } from '../src/utils/HttpError.js';

const frontendOrigin = 'http://localhost:5173';
const codeExecutionUsers = [];
const usersByToken = new Map([
  ['test-user-token', { id: '11111111-1111-4111-8111-111111111111', email: 'test@example.com' }],
  ['second-user-token', { id: '22222222-2222-4222-8222-222222222222', email: 'second@example.com' }],
]);
let server;
let baseUrl;

function createTestApp(repositoryFactory = createInMemoryRepositoryFactory()) {
  return createApp({
    frontendOrigins: [frontendOrigin, 'http://localhost:5174'],
    supabaseClientFactory: () => ({
      auth: {
        getUser: async (token) => {
          if (token === 'auth-network-error') throw new Error('private token details must not reach logs or responses');
          return { data: { user: usersByToken.get(token) ?? null }, error: usersByToken.has(token) ? null : new Error('Invalid test token') };
        },
      },
    }),
    repositoryFactory,
    codeExecutionService: {
      isConfigured: () => true,
      async execute(submission) {
        codeExecutionUsers.push(submission.userId);
        return {
          status: 'Accepted',
          statusId: 3,
          completed: true,
          stdout: 'sample output\n',
          stderr: '',
          compileOutput: '',
          message: '',
          time: '0.01',
          memory: 1024,
          exitCode: 0,
        };
      },
    },
  });
}

before(async () => {
  server = createTestApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (!server) return;
  server.close();
  await once(server, 'close');
});

async function request(path, { method = 'GET', body, origin, token = 'test-user-token' } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (origin) headers.Origin = origin;
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { response, body: text ? JSON.parse(text) : null };
}

test('health endpoint and configured CORS policy', async () => {
  const allowed = await request('/api/health', { origin: frontendOrigin, token: null });
  assert.equal(allowed.response.status, 200);
  assert.equal(allowed.response.headers.get('access-control-allow-origin'), frontendOrigin);
  assert.match(allowed.response.headers.get('x-request-id'), /^[0-9a-f-]{36}$/i);
  assert.equal(allowed.body.data.status, 'ok');

  const alternateLocalPort = await request('/api/health', { origin: 'http://localhost:5174', token: null });
  assert.equal(alternateLocalPort.response.status, 200);
  assert.equal(alternateLocalPort.response.headers.get('access-control-allow-origin'), 'http://localhost:5174');

  const denied = await request('/api/health', { origin: 'https://untrusted.example' });
  assert.equal(denied.response.status, 403);
  assert.equal(denied.body.error.code, 'CORS_ORIGIN_DENIED');
  assert.equal(denied.response.headers.get('access-control-allow-origin'), null);

  const preflight = await fetch(`${baseUrl}/api/dsa`, {
    method: 'OPTIONS',
    headers: { Origin: frontendOrigin, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization' },
  });
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get('access-control-allow-headers'), /authorization/i);
});

test('requires a verified bearer token and enforces per-user record ownership', async () => {
  const missingToken = await request('/api/dsa', { token: null });
  assert.equal(missingToken.response.status, 401);
  assert.equal(missingToken.body.error.code, 'AUTH_REQUIRED');

  const invalidToken = await request('/api/dsa', { token: 'not-a-valid-token' });
  assert.equal(invalidToken.response.status, 401);
  assert.equal(invalidToken.body.error.code, 'INVALID_TOKEN');

  const unavailableAuth = await request('/api/dsa', { token: 'auth-network-error' });
  assert.equal(unavailableAuth.response.status, 503);
  assert.equal(unavailableAuth.body.error.code, 'AUTH_SERVICE_UNAVAILABLE');
  assert.doesNotMatch(JSON.stringify(unavailableAuth.body), /private token details|auth-network-error/);

  const created = await request('/api/dsa', {
    method: 'POST',
    body: { name: 'Private record', topic: 'Ownership', difficulty: 'Easy', platform: 'Tests', status: 'Pending', date: new Date().toISOString().slice(0, 10) },
  });
  assert.equal(created.response.status, 201);
  const id = created.body.data.id;

  const ownList = await request('/api/dsa?topic=Ownership');
  assert.equal(ownList.body.data.count, 1);
  const otherList = await request('/api/dsa?topic=Ownership', { token: 'second-user-token' });
  assert.equal(otherList.body.data.count, 0);
  const otherGet = await request(`/api/dsa/${id}`, { token: 'second-user-token' });
  assert.equal(otherGet.response.status, 404);
  const otherDelete = await request(`/api/dsa/${id}`, { method: 'DELETE', token: 'second-user-token' });
  assert.equal(otherDelete.response.status, 404);

  const forgedOwner = await request('/api/dsa', {
    method: 'POST',
    body: { name: 'Forged owner', topic: 'Ownership', difficulty: 'Easy', platform: 'Tests', status: 'Pending', date: '2026-12-04', user_id: usersByToken.get('second-user-token').id },
  });
  assert.equal(forgedOwner.response.status, 400);
  assert.ok(forgedOwner.body.error.details.some((item) => item.field === 'user_id'));
  const cleanup = await request(`/api/dsa/${id}`, { method: 'DELETE' });
  assert.equal(cleanup.response.status, 200);
});

test('code execution is authenticated, validates submissions, and uses the verified user identity', async () => {
  const status = await request('/api/code/status', { token: null });
  assert.equal(status.response.status, 401);

  const invalid = await request('/api/code/execute', {
    method: 'POST',
    body: { language: 'bash', sourceCode: 'echo unsafe', stdin: '' },
  });
  assert.equal(invalid.response.status, 400);
  assert.equal(invalid.body.error.code, 'VALIDATION_ERROR');
  assert.equal(codeExecutionUsers.length, 0);

  const cResult = await request('/api/code/execute', {
    method: 'POST',
    body: { language: 'c', sourceCode: '#include <stdio.h>\nint main(void) { return 0; }', stdin: '' },
  });
  assert.equal(cResult.response.status, 200);

  const tooLarge = await request('/api/code/execute', {
    method: 'POST',
    body: { language: 'javascript', sourceCode: 'x'.repeat(20001), stdin: '' },
  });
  assert.equal(tooLarge.response.status, 400);
  assert.ok(tooLarge.body.error.details.some((item) => item.field === 'sourceCode'));

  const statusForUser = await request('/api/code/status');
  assert.equal(statusForUser.response.status, 200);
  assert.deepEqual(statusForUser.body.data, { configured: true });

  const result = await request('/api/code/execute', {
    method: 'POST',
    body: { language: 'javascript', sourceCode: 'console.log(1)', stdin: '' },
    token: 'second-user-token',
  });
  assert.equal(result.response.status, 200);
  assert.equal(result.body.data.stdout, 'sample output\n');
  assert.deepEqual(codeExecutionUsers, [
    usersByToken.get('test-user-token').id,
    usersByToken.get('second-user-token').id,
  ]);
});

test('DSA question bank progress uses existing status values and preserves user notes', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const bookmarked = await request('/api/dsa', {
    method: 'POST',
    body: {
      name: 'Maximum Contiguous Score',
      topic: 'Arrays',
      difficulty: 'Medium',
      platform: 'PlacementTrack Question Bank',
      status: 'Pending',
      date: today,
      notes: 'Keep my note.',
    },
  });
  assert.equal(bookmarked.response.status, 201);
  const id = bookmarked.body.data.id;

  const solved = await request(`/api/dsa/${id}`, {
    method: 'PUT',
    body: {
      name: 'Maximum Contiguous Score',
      topic: 'Arrays',
      difficulty: 'Medium',
      platform: 'PlacementTrack Question Bank',
      status: 'Solved',
      date: today,
      notes: 'Keep my note.',
    },
  });
  assert.equal(solved.body.data.status, 'Solved');
  assert.equal(solved.body.data.notes, 'Keep my note.');
  assert.doesNotMatch(solved.body.data.notes, /placementtrack-bookmarked/);

  const ownProgress = await request('/api/dsa?platform=PlacementTrack%20Question%20Bank');
  assert.equal(ownProgress.body.data.count, 1);
  const otherUserProgress = await request('/api/dsa?platform=PlacementTrack%20Question%20Bank', {
    token: 'second-user-token',
  });
  assert.equal(otherUserProgress.body.data.count, 0);

  const cleanup = await request(`/api/dsa/${id}`, { method: 'DELETE' });
  assert.equal(cleanup.response.status, 200);
});

test('dashboard and analytics keep available data when optional project history is missing', async () => {
  const repositories = createRepositories();
  repositories.projects.listProgressHistory = async () => {
    throw new HttpError(503, 'DATABASE_SCHEMA_UPDATE_REQUIRED', 'The test schema does not include project history.');
  };
  const isolatedServer = createTestApp(() => repositories).listen(0, '127.0.0.1');
  await once(isolatedServer, 'listening');
  const isolatedBaseUrl = `http://127.0.0.1:${isolatedServer.address().port}`;

  try {
    const [dashboardResponse, analyticsResponse] = await Promise.all([
      fetch(`${isolatedBaseUrl}/api/dashboard/summary`, { headers: { Authorization: 'Bearer test-user-token' } }),
      fetch(`${isolatedBaseUrl}/api/analytics/overview`, { headers: { Authorization: 'Bearer test-user-token' } }),
    ]);
    const dashboard = await dashboardResponse.json();
    const analytics = await analyticsResponse.json();

    assert.equal(dashboardResponse.status, 200);
    assert.equal(dashboard.data.dsa.total, 0);
    assert.deepEqual(dashboard.data.projectProgressHistory, {
      available: false,
      message: 'Project progress history has not been recorded. Current project progress remains available, but past changes cannot be reconstructed.',
    });
    assert.equal(analyticsResponse.status, 200);
    assert.equal(analytics.data.dashboard.dsa.total, 0);
    assert.deepEqual(analytics.data.weeklyReport.summary.projectProgressHistory, {
      available: false,
      complete: false,
    });
    assert.equal(dashboard.data.goalPriority.available, true);
  } finally {
    isolatedServer.close();
    await once(isolatedServer, 'close');
  }
});

test('goal schema capability endpoint reports database priority support without changing goal data', async () => {
  const capabilities = await request('/api/goals/capabilities');
  assert.equal(capabilities.response.status, 200);
  assert.deepEqual(capabilities.body.data, {
    priorityAvailable: true,
    prioritySortingAvailable: true,
  });
});

test('CRUD resources, derived dashboard/analytics, and filtering', async () => {
  const today = new Date().toISOString().slice(0, 10);
  const resources = [
    {
      path: '/api/dsa',
      filter: 'topic=Arrays',
      body: { name: 'Two Sum', topic: 'Arrays', difficulty: 'Easy', platform: 'Example', status: 'Solved', date: today, url: 'https://example.com/problem', notes: 'test record' },
      update: { name: 'Two Sum Updated', topic: 'Arrays', difficulty: 'Medium', platform: 'Example', status: 'Solved', date: today, url: 'https://example.com/problem', notes: 'updated test record' },
      expectedName: 'Two Sum Updated',
    },
    {
      path: '/api/goals',
      filter: 'category=DSA',
      body: { title: 'Review arrays', category: 'DSA', date: today, description: 'test record' },
      update: { title: 'Review arrays', category: 'DSA', date: today, description: 'updated test record', completed: true },
      expectedName: 'Review arrays',
    },
    {
      path: '/api/projects',
      filter: 'status=In%20Progress',
      body: { name: 'Prepboard API', description: 'test record', techStack: 'Node.js', status: 'In Progress', progress: 35, githubUrl: 'https://github.com/example/prepboard', deploymentUrl: 'https://example.com' },
      update: { name: 'Prepboard API', description: 'updated test record', techStack: 'Node.js', status: 'In Progress', progress: 60, githubUrl: 'https://github.com/example/prepboard', deploymentUrl: 'https://example.com' },
      expectedName: 'Prepboard API',
    },
    {
      path: '/api/internships',
      filter: 'status=Applied',
      body: { company: 'Example Co', role: 'Frontend Intern', applicationDate: today, applicationUrl: 'https://example.com/jobs', status: 'Applied', followUpDate: today, notes: 'test record' },
      update: { company: 'Example Co', role: 'Frontend Intern', applicationDate: today, applicationUrl: 'https://example.com/jobs', status: 'Interview', followUpDate: today, notes: 'updated test record' },
      expectedName: 'Example Co',
    },
  ];
  const created = [];

  for (const resource of resources) {
    const result = await request(resource.path, { method: 'POST', body: resource.body });
    assert.equal(result.response.status, 201);
    assert.equal(result.body.success, true);
    assert.ok(result.body.data.id);
    created.push({ ...resource, id: result.body.data.id });

    const getOne = await request(`${resource.path}/${result.body.data.id}`);
    assert.equal(getOne.response.status, 200);
    assert.equal(getOne.body.data.id, result.body.data.id);

    const filtered = await request(`${resource.path}?${resource.filter}`);
    assert.equal(filtered.response.status, 200);
    assert.equal(filtered.body.data.count, 1);
    if (resource.path === '/api/dsa') {
      const byPlatform = await request('/api/dsa?platform=Example');
      assert.equal(byPlatform.body.data.count, 1);
    }

    const update = await request(`${resource.path}/${result.body.data.id}`, { method: 'PUT', body: resource.update });
    assert.equal(update.response.status, 200);
    assert.equal(update.body.data[resource.path === '/api/goals' ? 'title' : resource.path === '/api/internships' ? 'company' : 'name'], resource.expectedName);
    if (resource.path === '/api/projects') assert.equal(update.body.data.progress, 60);
    if (resource.path === '/api/goals') {
      assert.equal(update.body.data.completed, true);
      assert.ok(update.body.data.completedAt);
      assert.equal(update.body.data.priority, undefined);
    }
  }

  const page = await request('/api/dsa?limit=1&offset=0&sortBy=date&sortOrder=desc');
  assert.equal(page.response.status, 200);
  assert.equal(page.body.data.count, 1);
  assert.equal(page.body.data.items.length, 1);
  const priorityFilteredGoals = await request('/api/goals?priority=Medium');
  assert.equal(priorityFilteredGoals.body.data.count, 0);

  const summary = await request(`/api/dashboard/summary?date=${today}`);
  assert.equal(summary.response.status, 200);
  assert.equal(summary.body.data.dsa.total, 1);
  assert.equal(summary.body.data.dsa.solved, 1);
  assert.equal(summary.body.data.goals.completed, 1);
  assert.equal(summary.body.data.goals.completionPercentage, 100);
  assert.equal(summary.body.data.projects.active, 1);
  assert.equal(summary.body.data.internships.byStatus.Interview, 1);
  assert.equal(summary.body.data.preparationStreak, 1);
  assert.equal(summary.body.data.streak.current, 1);
  assert.equal(summary.body.data.streak.longest, 1);
  assert.equal(summary.body.data.streak.totalActiveDays, 1);
  assert.equal(summary.body.data.streak.calendar.length, 30);
  assert.equal(summary.body.data.internships.dueTodayFollowUps.length, 1);
  assert.ok(summary.body.data.recentActivity.length);

  const overview = await request(`/api/analytics/overview?date=${today}`);
  assert.equal(overview.response.status, 200);
  assert.equal(overview.body.data.dsa.solved, 1);
  assert.equal(overview.body.data.dsa.byTopic[0].label, 'Arrays');
  assert.equal(overview.body.data.dsa.byDifficulty[0].difficulty, 'Easy');
  assert.equal(overview.body.data.goals.daily.at(-1).completionPercentage, 100);
  assert.equal(overview.body.data.projects[0].progress, 60);
  assert.equal(overview.body.data.internships.byStatus.find((item) => item.status === 'Interview').count, 1);
  assert.equal(overview.body.data.internships.dueTodayFollowUps.length, 1);
  assert.equal(overview.body.data.dsa.weakTopics.length, 0);

  const weeklyReport = await request(`/api/analytics/reports/weekly?date=${today}&timezone=UTC`);
  assert.equal(weeklyReport.response.status, 200);
  assert.equal(weeklyReport.body.data.summary.dsaSolved, 1);
  assert.equal(weeklyReport.body.data.summary.activeDays, 1);
  const monthlyReport = await request(`/api/analytics/reports/monthly?date=${today}&timezone=UTC`);
  assert.equal(monthlyReport.response.status, 200);
  assert.equal(monthlyReport.body.data.summary.goalsCompleted, 1);
  assert.equal(monthlyReport.body.data.summary.projectProgressChange, 25);

  const analyticsRoutes = [
    ['/api/analytics/dsa', 'byTopic'],
    ['/api/analytics/goals', 'daily'],
    ['/api/analytics/internships', 'byStatus'],
  ];
  for (const [path, property] of analyticsRoutes) {
    const result = await request(`${path}?date=${today}`);
    assert.equal(result.response.status, 200);
    assert.ok(result.body.data[property]);
  }

  for (const resource of created) {
    const deleted = await request(`${resource.path}/${resource.id}`, { method: 'DELETE' });
    assert.equal(deleted.response.status, 200);
    assert.deepEqual(deleted.body.data, { id: resource.id, deleted: true });
    const missing = await request(`${resource.path}/${resource.id}`);
    assert.equal(missing.response.status, 404);
  }
});

test('internship details validate, filter, map, and treat Withdrawn as terminal', async () => {
  const date = new Date().toISOString().slice(0, 10);
  const capabilities = await request('/api/internships/capabilities');
  assert.equal(capabilities.response.status, 200);
  assert.equal(capabilities.body.data.extendedFieldsAvailable, true);

  const created = await request('/api/internships', {
    method: 'POST',
    body: {
      company: 'Northstar Labs',
      role: 'Software Intern',
      applicationDate: date,
      followUpDate: date,
      status: 'Withdrawn',
      jobDescription: 'Build placement preparation tools.',
      location: 'Toronto',
      workMode: 'Remote',
      stipendAmount: 1250.5,
      stipendCurrency: 'usd',
      notes: 'User-owned record.',
    },
  });
  assert.equal(created.response.status, 201);
  assert.equal(created.body.data.stipendCurrency, 'USD');
  assert.equal(created.body.data.stipendAmount, 1250.5);
  assert.equal(created.body.data.workMode, 'Remote');
  assert.equal(created.body.data.jobDescription, 'Build placement preparation tools.');

  const filtered = await request('/api/internships?location=Toronto&workMode=Remote&status=Withdrawn');
  assert.equal(filtered.response.status, 200);
  assert.equal(filtered.body.data.count, 1);
  const analytics = await request(`/api/analytics/internships?date=${date}`);
  assert.equal(analytics.body.data.byStatus.find((item) => item.status === 'Withdrawn').count, 1);
  assert.equal(analytics.body.data.dueTodayFollowUps.length, 0);

  const invalidCurrency = await request('/api/internships', {
    method: 'POST',
    body: {
      company: 'Invalid Example',
      role: 'Intern',
      applicationDate: date,
      status: 'Applied',
      stipendAmount: 1000,
    },
  });
  assert.equal(invalidCurrency.response.status, 400);
  assert.equal(invalidCurrency.body.error.code, 'VALIDATION_ERROR');
  assert.equal(invalidCurrency.body.error.details[0].field, 'stipendCurrency');

  const removed = await request(`/api/internships/${created.body.data.id}`, { method: 'DELETE' });
  assert.equal(removed.response.status, 200);
});

test('rejects invalid records, IDs, queries, JSON, oversized bodies, and unknown routes', async () => {
  const missingRequired = await request('/api/dsa', { method: 'POST', body: { name: 'Incomplete' } });
  assert.equal(missingRequired.response.status, 400);
  assert.equal(missingRequired.body.error.code, 'VALIDATION_ERROR');
  assert.ok(missingRequired.body.error.details.some((item) => item.field === 'difficulty'));

  const invalidEnum = await request('/api/dsa', {
    method: 'POST',
    body: { name: 'Invalid', topic: 'Arrays', difficulty: 'Very Easy', platform: 'Example', status: 'Solved', date: '2026-12-04' },
  });

  assert.equal(invalidEnum.response.status, 400);
  assert.ok(invalidEnum.body.error.details.some((item) => item.field === 'difficulty'));

  const invalidProject = await request('/api/projects', {
    method: 'POST',
    body: { name: 'Invalid Project', status: 'Planning', progress: 101, githubUrl: 'javascript:alert(1)' },
  });
  assert.equal(invalidProject.response.status, 400);
  assert.equal(invalidProject.body.error.details.length, 2);

  const invalidId = await request('/api/dsa/not-a-uuid');
  assert.equal(invalidId.response.status, 400);
  assert.equal(invalidId.body.error.code, 'INVALID_ID');
  const missingId = await request('/api/dsa/00000000-0000-4000-8000-000000000000');
  assert.equal(missingId.response.status, 404);
  const invalidQuery = await request('/api/goals?completed=maybe');
  assert.equal(invalidQuery.response.status, 400);
  const invalidPage = await request('/api/goals?limit=101');
  assert.equal(invalidPage.response.status, 400);
  const invalidTimeZone = await request('/api/analytics/overview?timezone=not-a-time-zone');
  assert.equal(invalidTimeZone.response.status, 400);

  const invalidJson = await fetch(`${baseUrl}/api/dsa`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-user-token' }, body: '{invalid' });
  assert.equal(invalidJson.status, 400);
  assert.equal((await invalidJson.json()).error.code, 'INVALID_JSON');

  const oversized = await fetch(`${baseUrl}/api/dsa`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer test-user-token' },
    body: JSON.stringify({ padding: 'x'.repeat(101 * 1024) }),
  });
  assert.equal(oversized.status, 413);
  assert.equal((await oversized.json()).error.code, 'PAYLOAD_TOO_LARGE');

  const unknown = await request('/api/not-a-route');
  assert.equal(unknown.response.status, 404);
  assert.equal(unknown.body.error.code, 'ROUTE_NOT_FOUND');
});

test('DSA analytics identifies only sufficiently sampled weak topics', async () => {
  const date = new Date().toISOString().slice(0, 10);
  const createdIds = [];
  for (const [index, status] of ['Solved', 'Pending', 'Attempted'].entries()) {
    const result = await request('/api/dsa', {
      method: 'POST',
      body: {
        name: `Weak topic sample ${index}`,
        topic: 'WeakTopicTest',
        difficulty: 'Medium',
        platform: 'Tests',
        status,
        date,
      },
    });
    assert.equal(result.response.status, 201);
    createdIds.push(result.body.data.id);
  }

  const analytics = await request(`/api/analytics/dsa?date=${date}&timezone=UTC`);
  assert.equal(analytics.response.status, 200);
  assert.deepEqual(analytics.body.data.weakTopics, [{
    label: 'WeakTopicTest',
    total: 3,
    solved: 1,
    attempted: 1,
    pending: 1,
    solvedPercentage: 33,
  }]);

  for (const id of createdIds) {
    await request(`/api/dsa/${id}`, { method: 'DELETE' });
  }
});