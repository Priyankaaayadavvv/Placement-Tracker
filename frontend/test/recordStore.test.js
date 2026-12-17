import assert from 'node:assert/strict';
import { test } from 'node:test';
import { downloadLegacyRecordBackup, hasLegacyRecordStore } from '../src/services/recordStore.js';

test('legacy record backup downloads the stored JSON without changing browser storage', () => {
  const raw = JSON.stringify({ collections: { problems: [{ name: 'Private local record' }] } });
  let downloaded = false;
  const originalWindow = globalThis.window;
  const originalDocument = globalThis.document;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;
  globalThis.window = {
    localStorage: { getItem: () => raw },
    setTimeout: () => 1,
  };
  globalThis.document = {
    body: { append() {} },
    createElement: () => ({
      click() { downloaded = true; },
      remove() {},
    }),
  };
  URL.createObjectURL = (blob) => {
    assert.ok(blob instanceof Blob);
    return 'blob:backup';
  };
  URL.revokeObjectURL = () => {};

  try {
    assert.equal(hasLegacyRecordStore(), true);
    downloadLegacyRecordBackup();
    assert.equal(downloaded, true);
    assert.equal(window.localStorage.getItem('prepboard.records.v1'), raw);
  } finally {
    globalThis.window = originalWindow;
    globalThis.document = originalDocument;
    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  }
});
