import { supabase } from './supabase.js';

const environment = import.meta.env ?? {};
const apiBaseUrl = environment.VITE_API_BASE_URL?.trim().replace(/\/+$/, '') ?? '';

const resourcePaths = Object.freeze({
  problems: '/dsa',
  goals: '/goals',
  projects: '/projects',
  internships: '/internships',
});

export class ApiError extends Error {
  constructor(status, code, message, details, cause, requestId) {
    super(message, { cause });
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.requestId = requestId ?? null;
  }
}

function recordPayload(values) {
  const { id, createdAt, updatedAt, user_id, ...payload } = values;
  return payload;
}

export function createApiClient({
  baseUrl,
  getAccessToken,
  fetchImpl = globalThis.fetch,
  onUnauthorized = async () => {},
}) {
  const normalizedBaseUrl = baseUrl?.trim().replace(/\/+$/, '') ?? '';
  const inFlightGetRequests = new Map();

  async function invalidateSession() {
    try {
      await onUnauthorized();
    } catch (error) {
      throw new ApiError(401, 'SESSION_INVALID', 'Your session is no longer valid. Sign in again.', undefined, error);
    }
  }

  async function performRequest(path, { method, body }, accessToken) {
    const headers = { Authorization: `Bearer ${accessToken}` };
    const options = { method, headers };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(body);
    }

    let response;
    try {
      response = await fetchImpl(`${normalizedBaseUrl}${path}`, options);
    } catch (error) {
      throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach the API. Check that the backend is running.', undefined, error);
    }

    let payload;
    try {
      const text = await response.text();
      payload = text ? JSON.parse(text) : null;
    } catch (error) {
      throw new ApiError(response.status, 'INVALID_API_RESPONSE', 'The API returned an unreadable response.', undefined, error);
    }

    if (!response.ok || payload?.success !== true) {
      if (response.status === 401) await invalidateSession();
      const statusMessages = {
        401: 'Your session has expired. Sign in again to continue.',
        403: 'You do not have permission to perform this action.',
        404: 'The requested record or API route was not found.',
        500: 'The server could not complete the request. Try again later.',
      };
      throw new ApiError(
        response.status,
        payload?.error?.code ?? `HTTP_${response.status}`,
        payload?.requestId
          ? `${payload?.error?.message ?? statusMessages[response.status] ?? 'The API request failed.'} (Reference: ${payload.requestId})`
          : payload?.error?.message ?? statusMessages[response.status] ?? 'The API request failed.',
        payload?.error?.details,
        undefined,
        payload?.requestId,
      );
    }

    return payload.data;
  }

  async function request(path, { method = 'GET', body } = {}) {
    if (!normalizedBaseUrl) {
      throw new ApiError(0, 'API_NOT_CONFIGURED', 'Set VITE_API_BASE_URL in frontend/.env.');
    }

    let accessToken;
    try {
      accessToken = await getAccessToken();
    } catch (error) {
      if (error?.status === 401) await invalidateSession();
      throw error;
    }
    if (!accessToken) {
      await invalidateSession();
      throw new ApiError(401, 'AUTH_REQUIRED', 'Your session is missing. Sign in again to continue.');
    }

    const requestKey = method === 'GET'
      ? JSON.stringify([normalizedBaseUrl, path, accessToken])
      : null;
    if (requestKey && inFlightGetRequests.has(requestKey)) {
      return inFlightGetRequests.get(requestKey);
    }

    const pendingRequest = performRequest(path, { method, body }, accessToken);
    if (!requestKey) return pendingRequest;

    inFlightGetRequests.set(requestKey, pendingRequest);
    try {
      return await pendingRequest;
    } finally {
      if (inFlightGetRequests.get(requestKey) === pendingRequest) {
        inFlightGetRequests.delete(requestKey);
      }
    }
  }

  function getResourcePath(collection) {
    const resourcePath = resourcePaths[collection];
    if (!resourcePath) throw new TypeError(`Unsupported record collection: ${collection}`);
    return resourcePath;
  }

  function queryString({ filters = {}, search = '', sortBy, sortOrder, limit, offset } = {}) {
    const params = new URLSearchParams();
    if (search.trim()) params.set('q', search.trim());
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
    }
    if (sortBy) params.set('sortBy', sortBy);
    if (sortOrder) params.set('sortOrder', sortOrder);
    if (limit !== undefined) params.set('limit', String(limit));
    if (offset !== undefined) params.set('offset', String(offset));
    const query = params.toString();
    return query ? `?${query}` : '';
  }

  function analyticsQuery(date, timeZone) {
    const params = new URLSearchParams();
    if (date) params.set('date', date);
    if (timeZone) params.set('timezone', timeZone);
    const query = params.toString();
    return query ? `?${query}` : '';
  }

  return {
    request,
    records: {
      list(collection, options) {
        return request(`${getResourcePath(collection)}${queryString(options)}`).then((data) => data.items);
      },
      page(collection, options) {
        return request(`${getResourcePath(collection)}${queryString(options)}`);
      },
      capabilities(collection) {
        return request(`${getResourcePath(collection)}/capabilities`);
      },
      create(collection, values) {
        return request(getResourcePath(collection), { method: 'POST', body: recordPayload(values) });
      },
      update(collection, id, values) {
        return request(`${getResourcePath(collection)}/${encodeURIComponent(id)}`, {
          method: 'PUT',
          body: recordPayload(values),
        });
      },
      delete(collection, id) {
        return request(`${getResourcePath(collection)}/${encodeURIComponent(id)}`, { method: 'DELETE' });
      },
    },
    dashboard: {
      summary(date, timeZone) {
        return request(`/dashboard/summary${analyticsQuery(date, timeZone)}`);
      },
    },
    analytics: {
      overview(date, timeZone) {
        return request(`/analytics/overview${analyticsQuery(date, timeZone)}`);
      },
      dsa(date, timeZone) {
        return request(`/analytics/dsa${analyticsQuery(date, timeZone)}`);
      },
      goals(date) {
        return request(`/analytics/goals${analyticsQuery(date)}`);
      },
      internships(date) {
        return request(`/analytics/internships${analyticsQuery(date)}`);
      },
      weeklyReport(date, timeZone) {
        return request(`/analytics/reports/weekly${analyticsQuery(date, timeZone)}`);
      },
      monthlyReport(date, timeZone) {
        return request(`/analytics/reports/monthly${analyticsQuery(date, timeZone)}`);
      },
    },
    code: {
      status() {
        return request('/code/status');
      },
      execute(submission) {
        return request('/code/execute', { method: 'POST', body: submission });
      },
    },
  };
}

async function getCurrentAccessToken() {
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getSession();
  if (error) throw new ApiError(401, 'SESSION_UNAVAILABLE', 'Could not retrieve your current session.');
  return data.session?.access_token ?? null;
}

async function clearLocalSupabaseSession() {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) throw error;
}

export const api = createApiClient({
  baseUrl: apiBaseUrl,
  getAccessToken: getCurrentAccessToken,
  onUnauthorized: clearLocalSupabaseSession,
});
