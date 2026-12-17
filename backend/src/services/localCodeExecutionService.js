import { spawn, spawnSync } from 'node:child_process';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { createExecutionGuard } from '../utils/executionGuard.js';
import { HttpError } from '../utils/HttpError.js';

const supportedLanguages = ['c', 'cpp', 'java', 'python', 'javascript'];
const maxOutputBytes = 64 * 1024;
const compileTimeoutMs = 10000;
const defaultExecutionTimeoutMs = 5000;

function commandWorks(command, args = ['--version']) {
  try {
    const result = spawnSync(command, args, {
      encoding: 'utf8',
      timeout: 3000,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return result.status === 0;
  } catch {
    return false;
  }
}

function detectPythonCommand() {
  if (commandWorks('python3', ['--version'])) return { command: 'python3', prefixArgs: [] };
  if (commandWorks('python', ['--version'])) return { command: 'python', prefixArgs: [] };
  if (commandWorks('py', ['-3', '--version'])) return { command: 'py', prefixArgs: ['-3'] };
  return null;
}

/**
 * Probes locally installed compilers and runtimes for supported languages.
 */
export function detectLocalRuntimes() {
  const python = detectPythonCommand();
  const hasJava = commandWorks('javac', ['-version']) && commandWorks('java', ['-version']);

  return {
    c: commandWorks('gcc', ['--version']) ? { compiler: 'gcc' } : null,
    cpp: commandWorks('g++', ['--version']) ? { compiler: 'g++' } : null,
    java: hasJava ? { compiler: 'javac', runner: 'java' } : null,
    python,
    javascript: process.execPath ? { runner: process.execPath } : null,
  };
}

function stripJavaCommentsAndStrings(sourceCode) {
  return sourceCode
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/.*$/gm, ' ')
    .replace(/"(?:\\.|[^"\\])*"/g, '""')
    .replace(/'(?:\\.|[^'\\])*'/g, "''");
}

function detectJavaPublicClass(sourceCode) {
  const stripped = stripJavaCommentsAndStrings(sourceCode);
  const match = stripped.match(/\bpublic\s+(?:final\s+|abstract\s+)?class\s+([A-Za-z_$][A-Za-z0-9_$]*)\b/);
  return match ? match[1] : null;
}

async function resolveJavaMainClass(workDir, preferredClassName) {
  if (preferredClassName) return preferredClassName;
  const entries = await readdir(workDir);
  const classFiles = entries.filter((name) => name.endsWith('.class') && !name.includes('$'));
  if (classFiles.includes('Main.class')) return 'Main';
  if (classFiles.length > 0) return classFiles[0].slice(0, -'.class'.length);
  return 'Main';
}

function appendLimitedBuffer(chunks, currentBytes, nextChunk) {
  if (currentBytes >= maxOutputBytes) return { bytes: currentBytes, truncated: true };
  const remaining = maxOutputBytes - currentBytes;
  if (nextChunk.length <= remaining) {
    chunks.push(nextChunk);
    return { bytes: currentBytes + nextChunk.length, truncated: false };
  }
  chunks.push(nextChunk.subarray(0, remaining));
  return { bytes: maxOutputBytes, truncated: true };
}

function terminateChildTree(child) {
  if (!child.pid) return;
  try {
    child.kill('SIGKILL');
  } catch {
    // Process may have already exited.
  }
  if (process.platform === 'win32') {
    try {
      spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], {
        windowsHide: true,
        stdio: 'ignore',
        timeout: 2000,
      });
    } catch {
      // Ignore cleanup failure if process already closed.
    }
  }
}

function runProcess(command, args, { cwd, stdin = '', timeoutMs = defaultExecutionTimeoutMs, extraEnv = {} } = {}) {
  return new Promise((resolve, reject) => {
    const start = performance.now();
    let child;
    try {
      child = spawn(command, args, {
        cwd,
        env: { ...process.env, ...extraEnv },
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
    } catch (error) {
      reject(error);
      return;
    }

    const stdoutChunks = [];
    const stderrChunks = [];
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let stdoutTruncated = false;
    let stderrTruncated = false;
    let timedOut = false;
    let settled = false;

    const timer = setTimeout(() => {
      timedOut = true;
      terminateChildTree(child);
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      const next = appendLimitedBuffer(stdoutChunks, stdoutBytes, chunk);
      stdoutBytes = next.bytes;
      if (next.truncated) {
        stdoutTruncated = true;
        terminateChildTree(child);
      }
    });

    child.stderr.on('data', (chunk) => {
      const next = appendLimitedBuffer(stderrChunks, stderrBytes, chunk);
      stderrBytes = next.bytes;
      if (next.truncated) {
        stderrTruncated = true;
        terminateChildTree(child);
      }
    });

    child.stdin.on('error', () => {
      // Child may exit before consuming all stdin.
    });
    child.stdin.end(stdin);

    child.on('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });

    child.on('close', (exitCode) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const elapsedSeconds = ((performance.now() - start) / 1000).toFixed(3);
      let stdout = Buffer.concat(stdoutChunks).toString('utf8');
      let stderr = Buffer.concat(stderrChunks).toString('utf8');
      if (stdoutTruncated) stdout += '\n... [output truncated]';
      if (stderrTruncated) stderr += '\n... [output truncated]';
      resolve({ exitCode, stdout, stderr, timedOut, elapsedSeconds });
    });
  });
}

function formatCompilationError(compileResult) {
  const compileOutput = (compileResult.stderr || compileResult.stdout || '').trim()
    || (compileResult.timedOut ? 'Compilation timed out.' : 'Compilation failed.');
  return {
    status: 'Compilation Error',
    statusId: 6,
    completed: false,
    stdout: '',
    stderr: '',
    compileOutput,
    message: '',
    time: null,
    memory: null,
    exitCode: compileResult.exitCode ?? 1,
  };
}

function formatExecutionResult(runResult) {
  if (runResult.timedOut) {
    return {
      status: 'Time Limit Exceeded',
      statusId: 5,
      completed: false,
      stdout: runResult.stdout,
      stderr: runResult.stderr,
      compileOutput: '',
      message: 'Execution timed out.',
      time: runResult.elapsedSeconds,
      memory: null,
      exitCode: null,
    };
  }

  if (runResult.exitCode !== 0) {
    return {
      status: 'Runtime Error (NZEC)',
      statusId: 11,
      completed: false,
      stdout: runResult.stdout,
      stderr: runResult.stderr,
      compileOutput: '',
      message: runResult.stderr ? '' : `Process exited with code ${runResult.exitCode}.`,
      time: runResult.elapsedSeconds,
      memory: null,
      exitCode: runResult.exitCode,
    };
  }

  return {
    status: 'Accepted',
    statusId: 3,
    completed: true,
    stdout: runResult.stdout,
    stderr: runResult.stderr,
    compileOutput: '',
    message: '',
    time: runResult.elapsedSeconds,
    memory: null,
    exitCode: 0,
  };
}

/**
 * Executes submitted C, C++, Java, Python, and JavaScript programs using local compilers and runtimes.
 */
export function createLocalCodeExecutionService({
  runtimes,
  executionTimeoutMs = defaultExecutionTimeoutMs,
  maximumRequestsPerMinute = 20,
  maximumConcurrentExecutions = 4,
} = {}) {
  const guard = createExecutionGuard({ maximumRequestsPerMinute, maximumConcurrentExecutions });
  let cachedRuntimes = runtimes ?? null;

  function getRuntimes() {
    if (!cachedRuntimes) cachedRuntimes = detectLocalRuntimes();
    return cachedRuntimes;
  }

  function availableLanguages() {
    const detected = getRuntimes();
    return supportedLanguages.filter((language) => Boolean(detected[language]));
  }

  async function executeInTempDir({ language, sourceCode, stdin, runtime }) {
    const workDir = await mkdtemp(path.join(os.tmpdir(), 'placementtrack-run-'));
    try {
      const binaryName = process.platform === 'win32' ? 'main.exe' : 'main';

      if (language === 'c' || language === 'cpp') {
        const sourceName = language === 'c' ? 'main.c' : 'main.cpp';
        const compilerArgs = language === 'c'
          ? [sourceName, '-O2', '-o', binaryName]
          : [sourceName, '-std=c++17', '-O2', '-o', binaryName];
        await writeFile(path.join(workDir, sourceName), sourceCode, 'utf8');
        const compileResult = await runProcess(runtime.compiler, compilerArgs, {
          cwd: workDir,
          timeoutMs: compileTimeoutMs,
        });
        if (compileResult.timedOut || compileResult.exitCode !== 0) {
          return formatCompilationError(compileResult);
        }
        const runResult = await runProcess(path.join(workDir, binaryName), [], {
          cwd: workDir,
          stdin,
          timeoutMs: executionTimeoutMs,
        });
        return formatExecutionResult(runResult);
      }

      if (language === 'java') {
        const publicClass = detectJavaPublicClass(sourceCode);
        const sourceName = `${publicClass ?? 'Main'}.java`;
        await writeFile(path.join(workDir, sourceName), sourceCode, 'utf8');
        const compileResult = await runProcess(runtime.compiler, ['-encoding', 'UTF-8', sourceName], {
          cwd: workDir,
          timeoutMs: compileTimeoutMs,
        });
        if (compileResult.timedOut || compileResult.exitCode !== 0) {
          return formatCompilationError(compileResult);
        }
        const mainClass = await resolveJavaMainClass(workDir, publicClass);
        const runResult = await runProcess(runtime.runner, ['-Xmx128m', '-cp', workDir, mainClass], {
          cwd: workDir,
          stdin,
          timeoutMs: executionTimeoutMs,
        });
        return formatExecutionResult(runResult);
      }

      if (language === 'python') {
        await writeFile(path.join(workDir, 'main.py'), sourceCode, 'utf8');
        const runResult = await runProcess(runtime.command, [...runtime.prefixArgs, '-u', 'main.py'], {
          cwd: workDir,
          stdin,
          timeoutMs: executionTimeoutMs,
          extraEnv: { PYTHONIOENCODING: 'utf-8', PYTHONUTF8: '1' },
        });
        return formatExecutionResult(runResult);
      }

      if (language === 'javascript') {
        await writeFile(path.join(workDir, 'main.js'), sourceCode, 'utf8');
        const runResult = await runProcess(runtime.runner, ['--no-warnings', 'main.js'], {
          cwd: workDir,
          stdin,
          timeoutMs: executionTimeoutMs,
        });
        return formatExecutionResult(runResult);
      }

      throw new HttpError(400, 'INVALID_CODE_LANGUAGE', 'Choose C, C++, Java, Python, or JavaScript.');
    } finally {
      await rm(workDir, { recursive: true, force: true }).catch(() => {});
    }
  }

  return {
    isConfigured() {
      return availableLanguages().length > 0;
    },
    getStatus() {
      const languages = availableLanguages();
      return {
        configured: languages.length > 0,
        provider: 'local',
        availableLanguages: languages,
      };
    },
    async execute({ userId, language, sourceCode, stdin = '' }) {
      if (!supportedLanguages.includes(language)) {
        throw new HttpError(400, 'INVALID_CODE_LANGUAGE', 'Choose C, C++, Java, Python, or JavaScript.');
      }
      const runtime = getRuntimes()[language];
      if (!runtime) {
        throw new HttpError(
          503,
          'CODE_RUNTIME_UNAVAILABLE',
          `No local compiler or runtime is available for ${language}.`,
        );
      }
      return guard.run(userId, () => executeInTempDir({ language, sourceCode, stdin, runtime }));
    },
  };
}
