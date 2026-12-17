import assert from 'node:assert/strict';
import { test } from 'node:test';
import { serializeCsv } from '../src/utils/csvExport.js';

test('CSV export quotes delimiters, quotes, and embedded newlines', () => {
  const csv = serializeCsv([
    { value: 'comma, quote " and\nnewline', formula: ' =1+1' },
  ], [
    { key: 'value', label: 'Value' },
    { key: 'formula', label: 'Formula' },
  ]);

  assert.equal(csv, '\uFEFF"Value","Formula"\r\n"comma, quote "" and\nnewline","\' =1+1"');
});

test('empty CSV exports retain their meaningful header row', () => {
  assert.equal(
    serializeCsv([], [{ key: 'name', label: 'Problem name' }]),
    '\uFEFF"Problem name"',
  );
});
