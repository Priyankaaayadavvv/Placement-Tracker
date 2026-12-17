import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError, createApiClient } from '../src/services/api.js';

function response(data, { status = 200, success = true } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(success
      ? { success: true, data }
      : { success: false, error: { code: `HTTP_${status}`, message: `Request failed with ${status}.` } }),
  };
}

test('record list sends the access token and query filters to the API', async () => {
  let requestUrl;
  let requestOptions;
  const client = createApiClient({
    baseUrl: 'http://localhost:4000/api/',
    getAccessToken: async () => 'user-access-token',
    fetchImpl: async (url, options) => {
      requestUrl = url;
      requestOptions = options;
      return response({ items: [{ id: 'problem-1' }], count: 1 });
    },
  });

  const items = await client.records.list('problems', {
    filters: { difficulty: 'Easy' },
    search: 'Two Sum',
  });

  assert.deepEqual(items, [{ id: 'problem-1' }]);
  assert.equal(requestOptions.headers.Authorization, 'Bearer user-access-token');
  assert.equal(new URL(requestUrl).pathname, '/api/dsa');
  assert.equal(new URL(requestUrl).searchParams.get('difficulty'), 'Easy');
  assert.equal(new URL(requestUrl).searchParams.get('q'), 'Two Sum');
});

test('record pagination encodes sorting and page parameters', async () => {
  let requestUrl;
  const client = createApiClient({
    baseUrl: 'http://localhost:4000/api',
    getAccessToken: async () => 'user-access-token',
    fetchImpl: async (url) => {
      requestUrl = url;
      return response({ items: [], count: 40 });
    },
  });

  test('record schema capability reads use the authenticated resource route', async () => {
    let requestUrl;
    let authorization;
    const client = createApiClient({
      baseUrl: 'http://localhost:4000/api',
      getAccessToken: async () => 'user-access-token',
      fetchImpl: async (url, options) => {
        requestUrl = url;
        authorization = options.headers.Authorization;
        return response({ extendedFieldsAvailable: false });
      },
    });

    assert.deepEqual(await client.records.capabilities('internships'), { extendedFieldsAvailable: false });
    assert.equal(new URL(requestUrl).pathname, '/api/internships/capabilities');
    assert.equal(authorization, 'Bearer user-access-token');
  });

  assert.deepEqual(await client.records.page('goals', {
    filters: { priority: 'High' },
    search: 'practice',
    sortBy: 'date',
    sortOrder: 'desc',
    limit: 25,
    offset: 25,
  }), { items: [], count: 40 });
  const url = new URL(requestUrl);
  assert.equal(url.searchParams.get('priority'), 'High');
  assert.equal(url.searchParams.get('q'), 'practice');
  assert.equal(url.searchParams.get('sortBy'), 'date');
  assert.equal(url.searchParams.get('sortOrder'), 'desc');
  assert.equal(url.searchParams.get('limit'), '25');
  assert.equal(url.searchParams.get('offset'), '25');
});

test('record update strips server metadata and sends a JSON body', async () => {
  let requestOptions;
  const updated = { id: 'project-1', name: 'Updated project' };
  const client = createApiClient({
    baseUrl: 'http://localhost:4000/api',
    getAccessToken: async () => 'user-access-token',
    fetchImpl: async (_url, options) => {
      requestOptions = options;
      return response(updated);
    },
  });

  assert.deepEqual(await client.records.update('projects', 'project-1', {
    id: 'project-1',
    name: 'Updated project',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
    progress: 50,
  }), updated);
  assert.equal(requestOptions.method, 'PUT');
  assert.equal(requestOptions.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(requestOptions.body), { name: 'Updated project', progress: 50 });
});

test('code execution status and submissions use the authenticated API', async () => {
  const requests = [];
  const client = createApiClient({
    baseUrl: 'http://localhost:4000/api',
    getAccessToken: async () => 'user-access-token',
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return response(options.method === 'POST' ? { completed: true } : { configured: false });
    },
  });

  assert.deepEqual(await client.code.status(), { configured: false });
  assert.deepEqual(await client.code.execute({
    language: 'python',
    sourceCode: 'print(1)',
    stdin: '1',
  }), { completed: true });
  assert.equal(new URL(requests[0].url).pathname, '/api/code/status');
  assert.equal(new URL(requests[1].url).pathname, '/api/code/execute');
  assert.equal(requests[1].options.headers.Authorization, 'Bearer user-access-token');
  assert.deepEqual(JSON.parse(requests[1].options.body), {
    language: 'python',
    sourceCode: 'print(1)',
    stdin: '1',
  });
});

test('API errors preserve 401, 403, 404, and 500 responses', async () => {
  for (const status of [401, 403, 404, 500]) {
    const client = createApiClient({
      baseUrl: 'http://localhost:4000/api',
      getAccessToken: async () => 'user-access-token',
      fetchImpl: async () => response(null, { status, success: false }),
    });

    await assert.rejects(client.dashboard.summary(), (error) => (
      error instanceof ApiError
      && error.status === status
      && error.code === `HTTP_${status}`
      && error.message === `Request failed with ${status}.`
    ));
  }
});

test('dashboard and analytics calls preserve server request references on failures', async () => {
  const requests = [];
  const client = createApiClient({
    baseUrl: 'http://localhost:4000/api',
    getAccessToken: async () => 'user-access-token',
    fetchImpl: async (url) => {
      requests.push(new URL(url).pathname);
      if (url.includes('/analytics/overview')) {
        return {
          ok: false,
          status: 503,
          text: async () => JSON.stringify({
            success: false,
            error: { code: 'DATABASE_REQUEST_FAILED', message: 'The database request could not be completed.' },
            requestId: 'request-reference-123',
          }),
        };
      }
      return response({ dsa: { total: 0, solved: 0 } });
    },
  });

  assert.deepEqual(await client.dashboard.summary(), { dsa: { total: 0, solved: 0 } });
  await assert.rejects(client.analytics.overview(), (error) => (
    error instanceof ApiError
    && error.code === 'DATABASE_REQUEST_FAILED'
    && error.requestId === 'request-reference-123'
    && error.message.includes('Reference: request-reference-123')
  ));
  assert.deepEqual(requests, ['/api/dashboard/summary', '/api/analytics/overview']);
});

test('401 responses clear the local session and concurrent GETs share one request', async () => {
  let invalidationCount = 0;
  const unauthorizedClient = createApiClient({
    baseUrl: 'http://localhost:4000/api',
    getAccessToken: async () => 'user-access-token',
    fetchImpl: async () => response(null, { status: 401, success: false }),
    onUnauthorized: async () => { invalidationCount += 1; },
  });
  await assert.rejects(unauthorizedClient.dashboard.summary(), (error) => error.status === 401);
  assert.equal(invalidationCount, 1);

  let requestCount = 0;
  const client = createApiClient({
    baseUrl: 'http://localhost:4000/api',
    getAccessToken: async () => 'user-access-token',
    fetchImpl: async () => {
      requestCount += 1;
      await new Promise((resolve) => setTimeout(resolve, 0));
      return response({ summary: true });
    },
  });
  const results = await Promise.all([client.dashboard.summary(), client.dashboard.summary()]);
  assert.deepEqual(results, [{ summary: true }, { summary: true }]);
  assert.equal(requestCount, 1);
});

test('missing sessions and network failures are surfaced without fallback data', async () => {
  let fetchCalled = false;
  const noSessionClient = createApiClient({
    baseUrl: 'http://localhost:4000/api',
    getAccessToken: async () => null,
    fetchImpl: async () => {
      fetchCalled = true;
      return response({});
    },
  });

  await assert.rejects(noSessionClient.records.list('goals'), (error) => error.status === 401);
  assert.equal(fetchCalled, false);

  const networkClient = createApiClient({
    baseUrl: 'http://localhost:4000/api',
    getAccessToken: async () => 'user-access-token',
    fetchImpl: async () => { throw new Error('connection refused'); },
  });
  await assert.rejects(networkClient.records.list('goals'), (error) => (
    error instanceof ApiError && error.code === 'NETWORK_ERROR'
  ));
});
