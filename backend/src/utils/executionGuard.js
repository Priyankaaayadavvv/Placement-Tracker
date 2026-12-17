import { HttpError } from './HttpError.js';

/**
 * Enforces per-user request rate limits and server-wide concurrency caps for code execution.
 */
export function createExecutionGuard({
  maximumRequestsPerMinute = 10,
  maximumConcurrentExecutions = 4,
  windowMs = 60000,
} = {}) {
  const recentRequests = new Map();
  let activeExecutions = 0;

  function checkUserLimit(userId) {
    const now = Date.now();
    const recent = (recentRequests.get(userId) ?? []).filter((timestamp) => now - timestamp < windowMs);
    if (recent.length >= maximumRequestsPerMinute) {
      throw new HttpError(429, 'CODE_EXECUTION_RATE_LIMITED', 'You have reached the code execution limit. Try again in a minute.');
    }
    recent.push(now);
    recentRequests.set(userId, recent);
    if (recentRequests.size > 1000) {
      for (const [id, timestamps] of recentRequests) {
        if (!timestamps.some((timestamp) => now - timestamp < windowMs)) recentRequests.delete(id);
      }
    }
  }

  return {
    async run(userId, task) {
      if (activeExecutions >= maximumConcurrentExecutions) {
        throw new HttpError(429, 'CODE_EXECUTION_BUSY', 'The code execution service is busy. Try again shortly.');
      }
      checkUserLimit(userId);
      activeExecutions += 1;
      try {
        return await task();
      } finally {
        activeExecutions -= 1;
      }
    },
  };
}
