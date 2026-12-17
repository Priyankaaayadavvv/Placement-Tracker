import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getGoalsTrackerConfig, getInternshipTrackerConfig } from '../src/utils/trackerConfig.js';

test('migration-dependent tracker controls are hidden until database capabilities are confirmed', () => {
  const goalsWithoutPriority = getGoalsTrackerConfig(false, false);
  assert.equal(goalsWithoutPriority.fields.some((field) => field.name === 'priority'), false);
  assert.equal(goalsWithoutPriority.filters.some((filter) => filter.key === 'priority'), false);
  assert.equal(goalsWithoutPriority.columns.some((column) => column.key === 'priority'), false);

  const goalsWithPartialPrioritySchema = getGoalsTrackerConfig(true, false);
  assert.equal(goalsWithPartialPrioritySchema.fields.some((field) => field.name === 'priority'), true);
  assert.equal(goalsWithPartialPrioritySchema.sortOptions.some((option) => option.value === 'priority'), false);

  const oldInternshipSchema = getInternshipTrackerConfig(false);
  assert.equal(oldInternshipSchema.fields.some((field) => field.name === 'jobDescription'), false);
  assert.equal(oldInternshipSchema.fields.find((field) => field.name === 'status').options.includes('Withdrawn'), false);

  const extendedInternshipSchema = getInternshipTrackerConfig(true);
  for (const field of ['jobDescription', 'location', 'workMode', 'stipendAmount', 'stipendCurrency']) {
    assert.ok(extendedInternshipSchema.fields.some((item) => item.name === field));
  }
  assert.ok(extendedInternshipSchema.fields.find((field) => field.name === 'status').options.includes('Withdrawn'));
  assert.ok(extendedInternshipSchema.filters.some((filter) => filter.key === 'location'));
  assert.ok(extendedInternshipSchema.filters.some((filter) => filter.key === 'workMode'));
});
