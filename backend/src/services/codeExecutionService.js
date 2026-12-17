import { createExecutionGuard } from '../utils/executionGuard.js';
import { HttpError } from '../utils/HttpError.js';

const languageIds = Object.freeze({
  javascript: 63,
  python: 71,
  java: 62,
  cpp: 54,
  c: 50,
});

const pendingStatuses = new Set([1, 2]);

export function createCodeExecutionService(config, {
  fetchImpl = globalThis.fetch,
  requestTimeoutMs = 6000,
  executionTimeoutMs = 15000,
  pollIntervalMs = 300,
} = {}) {
  const guard = createExecutionGuard({ maximumRequestsPerMinute: 10, maximumConcurrentExecutions: 4 });
  const configured = Boolean(config?.apiUrl);

  async function request(url, options = {}) {
    let response;
    try {
      response = await fetchImpl(url, {
        ...options,
        signal: AbortSignal.timeout(requestTimeoutMs),
      });
    } catch (error) {
      const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
      throw new HttpError(
        timedOut ? 504 : 502,
        timedOut ? 'CODE_EXECUTION_REQUEST_TIMEOUT' : 'CODE_EXECUTION_SERVICE_UNAVAILABLE',
        timedOut
          ? 'The code execution service did not respond in time.'
          : 'The code execution service could not be reached.',
      );
    }

    if (!response.ok) {
      throw new HttpError(502, 'CODE_EXECUTION_SERVICE_ERROR', 'The code execution service rejected the request.');
    }

    try {
      return await response.json();
    } catch {
      throw new HttpError(502, 'CODE_EXECUTION_INVALID_RESPONSE', 'The code execution service returned an invalid response.');
    }
  }

  function headers() {
    return {
      'Content-Type': 'application/json',
      ...(config.apiKey ? { 'X-RapidAPI-Key': config.apiKey } : {}),
      ...(config.apiHost ? { 'X-RapidAPI-Host': config.apiHost } : {}),
    };
  }

  return {
    isConfigured() {
      return configured;
    },
    getStatus() {
      return configured ? { configured: true, provider: 'judge0' } : { configured: false };
    },
    async execute({ userId, language, sourceCode, stdin }) {
      if (!configured) {
        throw new HttpError(
          503,
          'CODE_EXECUTION_NOT_CONFIGURED',
          'Code execution is unavailable. Configure JUDGE0_API_URL on the backend.',
        );
      }
      if (!languageIds[language]) {
        throw new HttpError(400, 'INVALID_CODE_LANGUAGE', 'Choose C, C++, Java, Python, or JavaScript.');
      }
      return guard.run(userId, async () => {
        const deadline = Date.now() + executionTimeoutMs;
        const baseUrl = config.apiUrl.replace(/\/+$/, '');
        const submission = await request(`${baseUrl}/submissions?base64_encoded=false&wait=false`, {
          method: 'POST',
          headers: headers(),
          body: JSON.stringify({
            source_code: sourceCode,
            language_id: languageIds[language],
            stdin,
            cpu_time_limit: 2,
            wall_time_limit: 5,
            memory_limit: 128000,
          }),
        });

        if (!submission?.token) {
          if (submission?.status && !pendingStatuses.has(submission.status.id)) return formatResult(submission);
          throw new HttpError(502, 'CODE_EXECUTION_INVALID_RESPONSE', 'The execution service did not return a submission token.');
        }

        while (Date.now() < deadline) {
          await new Promise((resolve) => setTimeout(resolve, pollIntervalMs));
          const result = await request(
            `${baseUrl}/submissions/${encodeURIComponent(submission.token)}?base64_encoded=false`,
            { headers: headers() },
          );
          if (!pendingStatuses.has(result?.status?.id)) return formatResult(result);
        }
        throw new HttpError(504, 'CODE_EXECUTION_TIMEOUT', 'Execution did not finish within the allowed time. Try a smaller input or a more efficient solution.');
      });
    },
  };
}

function formatResult(result) {
  return {
    status: result.status?.description ?? 'Unknown',
    statusId: result.status?.id ?? null,
    completed: result.status?.id === 3,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    compileOutput: result.compile_output ?? '',
    message: result.message ?? '',
    time: result.time ?? null,
    memory: result.memory ?? null,
    exitCode: result.exit_code ?? null,
  };
}
