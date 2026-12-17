const snippetStoragePrefix = 'placementtrack.code-snippets.v1';

function storageKey(userId) {
  if (!userId) throw new Error('A signed-in account is required to access saved snippets.');
  return `${snippetStoragePrefix}.${encodeURIComponent(userId)}`;
}

function normalizedName(value) {
  const name = value.trim();
  if (!name) throw new Error('Enter a name before saving this snippet.');
  if (name.length > 80) throw new Error('Snippet names must be 80 characters or fewer.');
  return name;
}

function ensureUniqueName(snippets, name, excludedId) {
  if (snippets.some((snippet) => (
    snippet.id !== excludedId && snippet.name.toLocaleLowerCase() === name.toLocaleLowerCase()
  ))) {
    throw new Error('A snippet with that name already exists. Choose another name or use Rename.');
  }
}

function updateStorage(storage, userId, snippets) {
  storage.setItem(storageKey(userId), JSON.stringify(snippets));
}

export function readCodeSnippets(storage, userId) {
  const raw = storage.getItem(storageKey(userId));
  if (!raw) return [];
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed) || parsed.some((snippet) => (
    !snippet
    || typeof snippet.id !== 'string'
    || typeof snippet.name !== 'string'
    || typeof snippet.language !== 'string'
    || typeof snippet.sourceCode !== 'string'
    || typeof snippet.stdin !== 'string'
  ))) {
    throw new Error('Saved snippets are invalid. Remove or repair the local snippet data before continuing.');
  }
  return parsed;
}

export function saveCodeSnippet(storage, userId, values) {
  const name = normalizedName(values.name);
  const snippets = readCodeSnippets(storage, userId);
  ensureUniqueName(snippets, name);
  const snippet = {
    id: globalThis.crypto?.randomUUID?.() ?? `snippet-${Date.now()}`,
    name,
    language: values.language,
    sourceCode: values.sourceCode,
    stdin: values.stdin,
    updatedAt: new Date().toISOString(),
  };
  updateStorage(storage, userId, [...snippets, snippet]);
  return snippet;
}

export function updateCodeSnippet(storage, userId, snippetId, values) {
  const snippets = readCodeSnippets(storage, userId);
  const existing = snippets.find((snippet) => snippet.id === snippetId);
  if (!existing) throw new Error('Choose a saved snippet before saving changes.');
  const updated = {
    ...existing,
    language: values.language,
    sourceCode: values.sourceCode,
    stdin: values.stdin,
    updatedAt: new Date().toISOString(),
  };
  updateStorage(storage, userId, snippets.map((snippet) => snippet.id === snippetId ? updated : snippet));
  return updated;
}

export function renameCodeSnippet(storage, userId, snippetId, nextName) {
  const name = normalizedName(nextName);
  const snippets = readCodeSnippets(storage, userId);
  const existing = snippets.find((snippet) => snippet.id === snippetId);
  if (!existing) throw new Error('Choose a saved snippet before renaming it.');
  ensureUniqueName(snippets, name, snippetId);
  const renamed = { ...existing, name, updatedAt: new Date().toISOString() };
  updateStorage(storage, userId, snippets.map((snippet) => snippet.id === snippetId ? renamed : snippet));
  return renamed;
}

export function deleteCodeSnippet(storage, userId, snippetId) {
  const next = readCodeSnippets(storage, userId).filter((snippet) => snippet.id !== snippetId);
  updateStorage(storage, userId, next);
  return next;
}
