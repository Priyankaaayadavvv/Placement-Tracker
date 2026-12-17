import { useEffect, useMemo, useState } from 'react';
import Editor from '@monaco-editor/react';
import { Link, useSearchParams } from 'react-router-dom';
import { codingPracticeQuestions, findPracticeQuestion } from '../data/codingPracticeQuestions.js';
import { dsaQuestionBank } from '../data/dsaQuestionBank.js';
import { codeLanguages as languages, codingPracticeStarterCode as starterCode, playgroundBoilerplates } from '../data/playgroundTemplates.js';
import { dsaProblemPath } from '../utils/problemRoutes.js';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../services/api.js';
import {
  deleteCodeSnippet,
  readCodeSnippets,
  renameCodeSnippet,
  saveCodeSnippet,
  updateCodeSnippet,
} from '../services/codeSnippets.js';

export default function CodingPracticePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedQuestion = searchParams.get('question');
  const initialQuestion = findPracticeQuestion(requestedQuestion);
  const { user } = useAuth();
  const [mode, setMode] = useState('problem');
  const [questionId, setQuestionId] = useState(initialQuestion.id);
  const [problemLanguage, setProblemLanguage] = useState('javascript');
  const [playgroundLanguage, setPlaygroundLanguage] = useState('javascript');
  const [problemSourceCode, setProblemSourceCode] = useState(starterCode.javascript);
  const [playgroundSourceCode, setPlaygroundSourceCode] = useState(playgroundBoilerplates.javascript);
  const [playgroundBaseline, setPlaygroundBaseline] = useState(playgroundBoilerplates.javascript);
  const [problemStdin, setProblemStdin] = useState(initialQuestion.examples[0]?.input ?? '');
  const [playgroundStdin, setPlaygroundStdin] = useState('');
  const [snippets, setSnippets] = useState([]);
  const [snippetName, setSnippetName] = useState('');
  const [selectedSnippetId, setSelectedSnippetId] = useState('');
  const [snippetError, setSnippetError] = useState('');
  const [snippetNotice, setSnippetNotice] = useState('');
  const [configured, setConfigured] = useState(null);
  const [executionProvider, setExecutionProvider] = useState('');
  const [availableLanguages, setAvailableLanguages] = useState(null);
  const [statusError, setStatusError] = useState('');
  const [runError, setRunError] = useState('');
  const [result, setResult] = useState(null);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [running, setRunning] = useState(false);
  const question = useMemo(() => findPracticeQuestion(questionId), [questionId]);
  const language = mode === 'playground' ? playgroundLanguage : problemLanguage;
  const sourceCode = mode === 'playground' ? playgroundSourceCode : problemSourceCode;
  const stdin = mode === 'playground' ? playgroundStdin : problemStdin;

  function setSourceCode(value) {
    if (mode === 'playground') setPlaygroundSourceCode(value);
    else setProblemSourceCode(value);
  }

  function setStdin(value) {
    if (mode === 'playground') setPlaygroundStdin(value);
    else setProblemStdin(value);
  }

  useEffect(() => {
    let active = true;
    setCheckingStatus(true);
    api.code.status()
      .then((status) => {
        if (active) {
          setConfigured(Boolean(status.configured));
          setExecutionProvider(status.provider ?? (status.configured ? 'judge0' : ''));
          setAvailableLanguages(Array.isArray(status.availableLanguages) ? status.availableLanguages : null);
          setStatusError('');
        }
      })
      .catch((error) => {
        if (active) {
          setConfigured(false);
          setExecutionProvider('');
          setAvailableLanguages(null);
          setStatusError(error instanceof Error ? error.message : 'Execution service status could not be checked.');
        }
      })
      .finally(() => {
        if (active) setCheckingStatus(false);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!user?.id) {
      setSnippets([]);
      return;
    }
    try {
      setSnippets(readCodeSnippets(window.localStorage, user.id));
      setSnippetError('');
    } catch (error) {
      setSnippets([]);
      setSnippetError(error instanceof Error ? error.message : 'Saved snippets could not be loaded.');
    }
  }, [user?.id]);

  useEffect(() => {
    if (!requestedQuestion) return;
    const nextQuestion = findPracticeQuestion(requestedQuestion);
    setMode('problem');
    if (nextQuestion.id !== questionId) {
      setQuestionId(nextQuestion.id);
      setProblemStdin(nextQuestion.examples[0]?.input ?? '');
      setProblemSourceCode(starterCode[problemLanguage]);
      setResult(null);
      setRunError('');
    }
  }, [requestedQuestion, questionId, problemLanguage]);

  function selectQuestion(nextId) {
    const nextQuestion = findPracticeQuestion(nextId);
    setQuestionId(nextQuestion.id);
    setProblemStdin(nextQuestion.examples[0]?.input ?? '');
    setProblemSourceCode(starterCode[problemLanguage]);
    setResult(null);
    setRunError('');
    setSearchParams({ question: nextQuestion.id });
  }

  function selectLanguage(nextLanguage) {
    if (mode === 'playground') {
      if (nextLanguage === playgroundLanguage) return;
      if (playgroundSourceCode !== playgroundBaseline && !window.confirm('Replace your unsaved editor code with the selected language boilerplate?')) return;
      setPlaygroundLanguage(nextLanguage);
      setPlaygroundSourceCode(playgroundBoilerplates[nextLanguage]);
      setPlaygroundBaseline(playgroundBoilerplates[nextLanguage]);
      setPlaygroundStdin('');
      setSelectedSnippetId('');
      setSnippetName('');
      setSnippetNotice('Loaded the selected language boilerplate. Saved snippets were not changed.');
    } else {
      setProblemLanguage(nextLanguage);
      setProblemSourceCode(starterCode[nextLanguage]);
    }
    setResult(null);
    setRunError('');
  }

  function selectMode(nextMode) {
    setMode(nextMode);
    setResult(null);
    setRunError('');
    setSnippetError('');
    setSnippetNotice('');
    if (nextMode === 'playground') setSearchParams({});
    else setSearchParams({ question: questionId });
  }

  async function runCode() {
    if (!sourceCode.trim()) {
      setRunError('Write some code before running this program.');
      setResult(null);
      return;
    }
    setRunning(true);
    setRunError('');
    setResult(null);
    try {
      setResult(await api.code.execute({ language, sourceCode, stdin }));
    } catch (error) {
      setRunError(error instanceof Error ? error.message : 'Code execution could not be completed.');
    } finally {
      setRunning(false);
    }
  }

  function saveSnippet() {
    if (!user?.id) {
      setSnippetError('Sign in to save snippets to this browser profile.');
      return;
    }
    setSnippetError('');
    setSnippetNotice('');
    try {
      const saved = saveCodeSnippet(window.localStorage, user.id, {
        name: snippetName,
        language: playgroundLanguage,
        sourceCode: playgroundSourceCode,
        stdin: playgroundStdin,
      });
      setSnippets(readCodeSnippets(window.localStorage, user.id));
      setSelectedSnippetId(saved.id);
      setSnippetName(saved.name);
      setPlaygroundBaseline(saved.sourceCode);
      setSnippetNotice(`Saved “${saved.name}” in this browser profile.`);
    } catch (error) {
      setSnippetError(error instanceof Error ? error.message : 'The snippet could not be saved.');
    }
  }

  function openSnippet() {
    const snippet = snippets.find((item) => item.id === selectedSnippetId);
    if (!snippet) {
      setSnippetError('Choose a saved snippet to open.');
      return;
    }
    if (playgroundSourceCode !== playgroundBaseline && !window.confirm('Replace your unsaved editor code with this saved snippet?')) return;
    if (!languages.some((item) => item.value === snippet.language)) {
      setSnippetError('This snippet uses an unsupported language and cannot be opened.');
      return;
    }
    setMode('playground');
    setSearchParams({});
    setPlaygroundLanguage(snippet.language);
    setPlaygroundSourceCode(snippet.sourceCode);
    setPlaygroundBaseline(snippet.sourceCode);
    setPlaygroundStdin(snippet.stdin);
    setSnippetName(snippet.name);
    setSnippetError('');
    setSnippetNotice(`Opened “${snippet.name}”.`);
    setResult(null);
    setRunError('');
  }

  function saveSnippetChanges() {
    if (!user?.id || !selectedSnippetId) {
      setSnippetError('Choose a saved snippet before saving changes.');
      return;
    }
    try {
      const saved = updateCodeSnippet(window.localStorage, user.id, selectedSnippetId, {
        language: playgroundLanguage,
        sourceCode: playgroundSourceCode,
        stdin: playgroundStdin,
      });
      setSnippets(readCodeSnippets(window.localStorage, user.id));
      setPlaygroundBaseline(saved.sourceCode);
      setSnippetNotice(`Changes saved to “${saved.name}”.`);
      setSnippetError('');
    } catch (error) {
      setSnippetError(error instanceof Error ? error.message : 'The snippet could not be updated.');
    }
  }

  function renameSnippet() {
    if (!user?.id || !selectedSnippetId) {
      setSnippetError('Choose a saved snippet before renaming it.');
      return;
    }
    try {
      const renamed = renameCodeSnippet(window.localStorage, user.id, selectedSnippetId, snippetName);
      setSnippets(readCodeSnippets(window.localStorage, user.id));
      setSnippetName(renamed.name);
      setSnippetNotice(`Renamed snippet to “${renamed.name}”.`);
      setSnippetError('');
    } catch (error) {
      setSnippetError(error instanceof Error ? error.message : 'The saved snippet could not be renamed.');
    }
  }

  function removeSnippet() {
    if (!user?.id || !selectedSnippetId) {
      setSnippetError('Choose a saved snippet to remove.');
      return;
    }
    const snippet = snippets.find((item) => item.id === selectedSnippetId);
    if (!window.confirm(`Delete “${snippet?.name ?? 'this snippet'}” from this browser profile?`)) return;
    try {
      const next = deleteCodeSnippet(window.localStorage, user.id, selectedSnippetId);
      setSnippets(next);
      setSelectedSnippetId('');
      setSnippetName('');
      setSnippetNotice('Saved snippet removed from this browser profile.');
      setSnippetError('');
    } catch (error) {
      setSnippetError(error instanceof Error ? error.message : 'The saved snippet could not be removed.');
    }
  }

  function resetCode() {
    if (mode === 'playground') {
      if (playgroundSourceCode !== playgroundBaseline && !window.confirm('Replace your unsaved editor code with the language boilerplate?')) return;
      const boilerplate = playgroundBoilerplates[playgroundLanguage];
      setPlaygroundSourceCode(boilerplate);
      setPlaygroundBaseline(boilerplate);
      setPlaygroundStdin('');
      setSelectedSnippetId('');
      setSnippetName('');
      setSnippetNotice('Reset to language boilerplate. Saved snippets were not changed.');
    } else {
      setProblemSourceCode(starterCode[problemLanguage]);
    }
    setResult(null);
    setRunError('');
  }

  const languageAvailable = Boolean(configured) && (!availableLanguages || availableLanguages.includes(language));
  const selectedLanguageLabel = languages.find((item) => item.value === language)?.label ?? language;
  const executionError = result && !result.completed
    ? result.compileOutput || result.stderr || result.message || `Execution ended with status: ${result.status}.`
    : '';

  return (
    <section className="coding-page" aria-labelledby="coding-page-title">
      <div className="page-heading-row">
        <div>
          <p className="eyebrow">PLACEMENTTRACK · HANDS-ON PRACTICE</p>
          <h1 id="coding-page-title">Coding Practice</h1>
          <p className="page-description">Solve a guided exercise or work in a separate personal coding playground.</p>
        </div>
      </div>

      <div className="coding-mode-tabs" role="tablist" aria-label="Coding workspace">
        <button aria-selected={mode === 'problem'} className={mode === 'problem' ? 'active' : ''} onClick={() => selectMode('problem')} role="tab" type="button">Practice problems</button>
        <button aria-selected={mode === 'playground'} className={mode === 'playground' ? 'active' : ''} onClick={() => selectMode('playground')} role="tab" type="button">Personal playground</button>
      </div>

      {checkingStatus ? (
        <p className="notice" role="status">Checking the configured execution service…</p>
      ) : configured && !languageAvailable ? (
        <p className="notice notice-error" role="status">
          The {selectedLanguageLabel} compiler/runtime is not available on the backend server. Switch to an available language or install the {selectedLanguageLabel} toolchain.
        </p>
      ) : configured ? (
        <p className="notice" role="status">
          {executionProvider === 'local'
            ? 'Code compiles and runs on the local backend using installed compilers and runtimes. Compare output yourself; execution does not automatically grade your solution.'
            : 'Code is sent to the configured Judge0 service for isolated execution. Compare output yourself; execution does not automatically grade your solution.'}
        </p>
      ) : (
        <p className="notice" role="status">
          {statusError
            ? `Execution service unavailable: ${statusError}`
            : 'Code execution is disabled because no execution provider or local compiler is available. The editor and local snippets remain available; no code has been submitted.'}
        </p>
      )}

      <div className="coding-workspace">
        <aside className="coding-exercise-panel">
          {mode === 'problem' ? (
            <>
              <label className="form-field">
                <span>Coding exercise</span>
                <select onChange={(event) => selectQuestion(event.target.value)} value={questionId}>
                  <optgroup label={`DSA Problems (${dsaQuestionBank.length})`}>
                    {dsaQuestionBank.map((item) => (
                      <option key={item.id} value={item.id}>
                        {String(item.number).padStart(2, '0')}. {item.title} ({item.difficulty})
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label={`Warm-up Exercises (${codingPracticeQuestions.length})`}>
                    {codingPracticeQuestions.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title} ({item.difficulty})
                      </option>
                    ))}
                  </optgroup>
                </select>
              </label>
              <div className="coding-exercise-heading">
                <span className="status-badge">{question.topic}</span>
                <span className={`status-badge ${question.difficulty.toLowerCase()}`}>{question.difficulty}</span>
              </div>
              <h2>{question.title}</h2>
              <p>{question.description}</p>
              {question.examples.map((example, index) => (
                <div key={`${question.id}-example-${index}`}>
                  <h3>{question.examples.length > 1 ? `Example ${index + 1} input` : 'Example input'}</h3>
                  <pre>{example.input || 'No sample input'}</pre>
                  <h3>{question.examples.length > 1 ? `Example ${index + 1} output` : 'Expected output'}</h3>
                  <pre>{example.output || 'No sample output'}</pre>
                </div>
              ))}
              {question.constraints?.length > 0 && (
                <>
                  <h3>Constraints</h3>
                  <ul>{question.constraints.map((item) => <li key={item}>{item}</li>)}</ul>
                </>
              )}
              {dsaQuestionBank.some((item) => item.id === question.id) && (
                <Link className="inline-link" to={dsaProblemPath(question.id)}>
                  View full DSA notes &amp; hints ↗
                </Link>
              )}
            </>
          ) : (
            <div className="playground-snippets">
              <p className="eyebrow">PERSONAL WORKSPACE</p>
              <h2>Code Playground</h2>
              <p>Select a language in the editor toolbar to load its boilerplate, or manage saved snippets below.</p>
              <label className="form-field">
                <span>Saved snippets</span>
                <select
                  onChange={(event) => {
                    const nextId = event.target.value;
                    setSelectedSnippetId(nextId);
                    setSnippetName(snippets.find((snippet) => snippet.id === nextId)?.name ?? '');
                  }}
                  value={selectedSnippetId}
                >
                  <option value="">Choose a saved snippet</option>
                  {snippets.map((snippet) => <option key={snippet.id} value={snippet.id}>{snippet.name} · {languages.find((item) => item.value === snippet.language)?.label ?? snippet.language}</option>)}
                </select>
              </label>
              <div className="snippet-actions">
                <button className="button button-secondary" disabled={!selectedSnippetId} onClick={openSnippet} type="button">Load</button>
                <button className="button button-secondary" disabled={!selectedSnippetId} onClick={saveSnippetChanges} type="button">Save changes</button>
                <button className="text-button" disabled={!selectedSnippetId} onClick={renameSnippet} type="button">Rename</button>
                <button className="text-button" disabled={!selectedSnippetId} onClick={removeSnippet} type="button">Delete</button>
              </div>
              <label className="form-field snippet-name-field">
                <span>Name for Save as / Rename</span>
                <input maxLength={80} onChange={(event) => setSnippetName(event.target.value)} placeholder="e.g. Binary search notes" value={snippetName} />
              </label>
              <div className="snippet-actions">
                <button className="button button-secondary" onClick={saveSnippet} type="button">Save as new</button>
              </div>
              <p className="snippet-storage-note">Boilerplates are not saved snippets. Saved snippets stay local to this browser and are separated by signed-in account; they are not synced to the server.</p>
              {snippetNotice && <p className="snippet-message" role="status">{snippetNotice}</p>}
              {snippetError && <p className="notice notice-error" role="alert">{snippetError}</p>}
            </div>
          )}
        </aside>

        <div className="coding-editor-panel">
          <div className="editor-toolbar">
            <label className="filter-field">
              <span className="sr-only">Programming language</span>
              <select onChange={(event) => selectLanguage(event.target.value)} value={language}>
                {languages.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
            <div className="editor-actions">
              <button className="button button-secondary" onClick={resetCode} type="button">{mode === 'playground' ? 'Reset to Boilerplate' : 'Reset code'}</button>
              <button className="button button-secondary" onClick={() => { setResult(null); setRunError(''); }} type="button">Clear output</button>
              <button className="button button-primary" disabled={!languageAvailable || running || checkingStatus} onClick={() => { void runCode(); }} type="button">
                {running ? 'Running…' : 'Run code'}
              </button>
            </div>
          </div>

          <div className="monaco-editor-frame" aria-label="Code editor">
            <Editor
              height="420px"
              language={language}
              onChange={(value) => setSourceCode(value ?? '')}
              options={{
                automaticLayout: true,
                fontSize: 14,
                lineNumbers: 'on',
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                tabSize: 2,
                wordWrap: 'on',
              }}
              theme="vs-dark"
              value={sourceCode}
            />
          </div>

          <label className="form-field coding-input-field">
            <span>{mode === 'playground' ? 'Custom input (stdin)' : 'Custom test input (stdin)'}</span>
            <textarea onChange={(event) => setStdin(event.target.value)} rows="5" value={stdin} />
          </label>

          {runError && <section className="execution-panel execution-error" aria-labelledby="execution-error-title">
            <h2 id="execution-error-title">Execution error</h2>
            <pre>{runError}</pre>
          </section>}
          {running && (
            <p className="execution-panel" role="status">
              {executionProvider === 'local'
                ? 'Compiling and running code…'
                : 'Submitting code to the configured Judge0 service and waiting for execution…'}
            </p>
          )}
          {executionError && <section className="execution-panel execution-error" aria-labelledby="execution-error-title">
            <h2 id="execution-error-title">
              {result.status === 'Compilation Error'
                ? 'Compilation error'
                : result.status.startsWith('Runtime Error')
                  ? 'Runtime error'
                  : 'Execution did not complete'}
            </h2>
            <p>Status: {result.status}</p>
            <pre>{executionError}</pre>
            {result.stdout && (
              <>
                <h3>Program output before execution ended</h3>
                <pre>{result.stdout}</pre>
              </>
            )}
          </section>}
          {result?.completed && <section className="execution-panel" aria-labelledby="execution-output-title">
            <h2 id="execution-output-title">Program output</h2>
            <p>Execution completed without a reported runtime error. Compare the output with the expected result.</p>
            <pre>{result.stdout || 'No output was produced.'}</pre>
            {result.stderr && (
              <>
                <h3>Standard error</h3>
                <pre>{result.stderr}</pre>
              </>
            )}
            <p className="execution-meta">Status: {result.status}{result.time ? ` · ${result.time}s` : ''}{result.memory ? ` · ${result.memory} KB` : ''}</p>
          </section>}
        </div>
      </div>
    </section>
  );
}
