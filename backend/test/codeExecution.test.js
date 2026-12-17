import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readJudge0Config } from '../src/config/judge0.js';
import { createCodeExecutionService } from '../src/services/codeExecutionService.js';
import { createLocalCodeExecutionService, detectLocalRuntimes } from '../src/services/localCodeExecutionService.js';

function jsonResponse(payload, { ok = true } = {}) {
  return { ok, json: async () => payload };
}

test('Judge0 configuration is optional and rejects insecure non-local endpoints', () => {
  assert.equal(readJudge0Config({}), null);
  assert.deepEqual(readJudge0Config({ JUDGE0_API_URL: 'http://localhost:2358' }), {
    apiUrl: 'http://localhost:2358',
    apiKey: '',
    apiHost: '',
  });
  assert.throws(() => readJudge0Config({ JUDGE0_API_URL: 'http://example.test' }), {
    code: 'JUDGE0_CONFIGURATION_INVALID',
  });
  assert.throws(() => readJudge0Config({ JUDGE0_API_KEY: 'key-without-url' }), {
    code: 'JUDGE0_CONFIGURATION_INVALID',
  });
});

test('code execution reports an explicit configuration error when Judge0 is absent', async () => {
  const service = createCodeExecutionService(null);
  assert.equal(service.isConfigured(), false);
  await assert.rejects(service.execute({
    userId: 'user-1',
    language: 'javascript',
    sourceCode: 'console.log(1)',
    stdin: '',
  }), {
    status: 503,
    code: 'CODE_EXECUTION_NOT_CONFIGURED',
  });
});

test('Judge0 submission uses the selected runtime, protected credentials, and bounded execution options', async () => {
  const calls = [];
  const service = createCodeExecutionService({
    apiUrl: 'https://judge0.example',
    apiKey: 'backend-only-test-key',
    apiHost: 'judge0.example',
  }, {
    fetchImpl: async (url, options) => {
      calls.push({ url: String(url), options });
      if (options.method === 'POST') return jsonResponse({ token: 'submission-token' });
      return jsonResponse({
        status: { id: 3, description: 'Accepted' },
        stdout: '42\n',
        stderr: null,
        compile_output: null,
        exit_code: 0,
        time: '0.01',
        memory: 2048,
      });
    },
    pollIntervalMs: 0,
  });

  test('Judge0 uses the documented C language identifier', async () => {
    let submittedBody;
    const service = createCodeExecutionService({ apiUrl: 'https://judge0.example' }, {
      fetchImpl: async (url, options) => {
        if (options.method === 'POST') {
          submittedBody = JSON.parse(options.body);
          return jsonResponse({
            status: { id: 3, description: 'Accepted' },
            stdout: '',
            stderr: null,
            compile_output: null,
          });
        }
        throw new Error(`Unexpected poll request: ${url}`);
      },
    });

    const result = await service.execute({
      userId: 'user-1',
      language: 'c',
      sourceCode: '#include <stdio.h>\nint main(void) { return 0; }',
      stdin: '',
    });

    assert.equal(submittedBody.language_id, 50);
    assert.equal(result.completed, true);
  });

  const result = await service.execute({
    userId: 'user-1',
    language: 'python',
    sourceCode: 'print(42)',
    stdin: '',
  });

  assert.equal(calls.length, 2);
  assert.match(calls[0].url, /\/submissions\?base64_encoded=false&wait=false$/);
  assert.equal(calls[0].options.headers['X-RapidAPI-Key'], 'backend-only-test-key');
  assert.equal(calls[0].options.headers['X-RapidAPI-Host'], 'judge0.example');
  assert.equal(calls[0].options.signal.aborted, false);
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    source_code: 'print(42)',
    language_id: 71,
    stdin: '',
    cpu_time_limit: 2,
    wall_time_limit: 5,
    memory_limit: 128000,
  });
  assert.equal(result.completed, true);
  assert.equal(result.stdout, '42\n');
  assert.equal(JSON.stringify(result).includes('backend-only-test-key'), false);
});

test('Judge0 errors are sanitized instead of exposing service response content', async () => {
  const service = createCodeExecutionService({ apiUrl: 'https://judge0.example' }, {
    fetchImpl: async () => jsonResponse({ secret: 'private upstream response' }, { ok: false }),
  });

  await assert.rejects(service.execute({
    userId: 'user-1',
    language: 'javascript',
    sourceCode: 'console.log(1)',
    stdin: '',
  }), (error) => (
    error.code === 'CODE_EXECUTION_SERVICE_ERROR'
    && !error.message.includes('private upstream response')
  ));
});

test('local execution service runs JavaScript and handles runtime errors and timeouts', async () => {
  const service = createLocalCodeExecutionService({ executionTimeoutMs: 600 });
  const status = service.getStatus();
  assert.equal(status.configured, true);
  assert.equal(status.provider, 'local');
  assert.ok(status.availableLanguages.includes('javascript'));

  const okResult = await service.execute({
    userId: 'user-1',
    language: 'javascript',
    sourceCode: "const fs = require('node:fs');\nconst parts = fs.readFileSync(0, 'utf8').trim().split(/\\s+/).map(Number);\nconsole.log(parts[0] + parts[1]);",
    stdin: '12 -5',
  });
  assert.equal(okResult.completed, true);
  assert.equal(okResult.status, 'Accepted');
  assert.equal(okResult.stdout.trim(), '7');

  const errResult = await service.execute({
    userId: 'user-1',
    language: 'javascript',
    sourceCode: 'throw new Error("boom");',
    stdin: '',
  });
  assert.equal(errResult.completed, false);
  assert.equal(errResult.status, 'Runtime Error (NZEC)');
  assert.match(errResult.stderr, /boom/);

  const timeoutResult = await service.execute({
    userId: 'user-1',
    language: 'javascript',
    sourceCode: 'while (true) {}',
    stdin: '',
  });
  assert.equal(timeoutResult.completed, false);
  assert.equal(timeoutResult.status, 'Time Limit Exceeded');
});

test('local execution service compiles and runs C, C++, Java, and Python when installed', async (t) => {
  const runtimes = detectLocalRuntimes();
  const service = createLocalCodeExecutionService({ runtimes });

  if (runtimes.python) {
    await t.test('Python', async () => {
      const result = await service.execute({
        userId: 'user-py',
        language: 'python',
        sourceCode: 'import sys\na, b = map(int, sys.stdin.read().split())\nprint(a + b)',
        stdin: '12 -5',
      });
      assert.equal(result.completed, true);
      assert.equal(result.stdout.trim(), '7');
    });
  }

  if (runtimes.c) {
    await t.test('C', async () => {
      const result = await service.execute({
        userId: 'user-c',
        language: 'c',
        sourceCode: '#include <stdio.h>\nint main(void) { int a, b; scanf("%d %d", &a, &b); printf("%d\\n", a + b); return 0; }',
        stdin: '12 -5',
      });
      assert.equal(result.completed, true);
      assert.equal(result.stdout.trim(), '7');

      const badCompile = await service.execute({
        userId: 'user-c',
        language: 'c',
        sourceCode: 'int main(void) { return missing_symbol; }',
        stdin: '',
      });
      assert.equal(badCompile.completed, false);
      assert.equal(badCompile.status, 'Compilation Error');
      assert.ok(badCompile.compileOutput.length > 0);
    });
  }

  if (runtimes.cpp) {
    await t.test('C++', async () => {
      const result = await service.execute({
        userId: 'user-cpp',
        language: 'cpp',
        sourceCode: '#include <iostream>\nusing namespace std;\nint main() { int a, b; cin >> a >> b; cout << (a + b) << endl; return 0; }',
        stdin: '12 -5',
      });
      assert.equal(result.completed, true);
      assert.equal(result.stdout.trim(), '7');
    });
  }

  if (runtimes.java) {
    await t.test('Java', async () => {
      const mainResult = await service.execute({
        userId: 'user-java',
        language: 'java',
        sourceCode: 'import java.util.*;\npublic class Main {\n  public static void main(String[] args) {\n    Scanner s = new Scanner(System.in);\n    System.out.println(s.nextInt() + s.nextInt());\n  }\n}',
        stdin: '12 -5',
      });
      assert.equal(mainResult.completed, true);
      assert.equal(mainResult.stdout.trim(), '7');

      const namedClassResult = await service.execute({
        userId: 'user-java',
        language: 'java',
        sourceCode: 'public class CustomRunner { public static void main(String[] args) { System.out.println("ok"); } }',
        stdin: '',
      });
      assert.equal(namedClassResult.completed, true);
      assert.equal(namedClassResult.stdout.trim(), 'ok');
    });
  }
});

test('local execution service reports unavailable runtime cleanly', async () => {
  const service = createLocalCodeExecutionService({
    runtimes: { c: null, cpp: null, java: null, python: null, javascript: null },
  });
  assert.equal(service.isConfigured(), false);
  await assert.rejects(service.execute({
    userId: 'user-1',
    language: 'python',
    sourceCode: 'print(1)',
    stdin: '',
  }), {
    status: 503,
    code: 'CODE_RUNTIME_UNAVAILABLE',
  });
});
