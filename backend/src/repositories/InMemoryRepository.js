import { randomUUID } from 'node:crypto';

export class InMemoryRepository {
  #records = new Map();
  #progressHistory = [];

  list({ filters = {}, search = '', searchFields = [], sortBy, sortOrder = 'asc' } = {}) {
    const normalizedSearch = search.trim().toLocaleLowerCase();
    const records = [...this.#records.values()]
      .filter((record) => Object.entries(filters).every(([field, value]) => value === undefined || record[field] === value))
      .filter((record) => !normalizedSearch || searchFields.some((field) => String(record[field] ?? '').toLocaleLowerCase().includes(normalizedSearch)));
    if (sortBy) records.sort((left, right) => compareValues(left[sortBy], right[sortBy], sortOrder, sortBy));
    return records.map((record) => structuredClone(record));
  }

  listPage(options = {}) {
    const records = this.list(options);
    const offset = options.offset ?? 0;
    const limit = options.limit ?? 25;
    return { items: records.slice(offset, offset + limit), count: records.length };
  }

  listProgressHistory({ from, to } = {}) {
    return this.#progressHistory
      .filter((item) => (!from || item.recordedAt >= from) && (!to || item.recordedAt < to))
      .map((item) => structuredClone(item));
  }

  findById(id) {
    const record = this.#records.get(id);
    return record ? structuredClone(record) : null;
  }

  insert(values) {
    const now = new Date().toISOString();
    const record = { ...structuredClone(values), id: randomUUID(), createdAt: now, updatedAt: now };
    this.#records.set(record.id, record);
    if (Object.hasOwn(record, 'progress')) {
      this.#progressHistory.push({
        id: randomUUID(),
        projectId: record.id,
        previousProgress: record.progress,
        newProgress: record.progress,
        recordedAt: now,
      });
    }
    return structuredClone(record);
  }

  update(id, values) {
    const existing = this.#records.get(id);
    if (!existing) return null;
    const record = { ...existing, ...structuredClone(values), id: existing.id, createdAt: existing.createdAt, updatedAt: new Date().toISOString() };
    this.#records.set(id, record);
    if (Object.hasOwn(existing, 'progress') && existing.progress !== record.progress) {
      this.#progressHistory.push({
        id: randomUUID(),
        projectId: record.id,
        previousProgress: existing.progress,
        newProgress: record.progress,
        recordedAt: record.updatedAt,
      });
    }
    return structuredClone(record);
  }

  delete(id) {
    const existing = this.#records.get(id);
    if (!existing) return null;
    this.#records.delete(id);
    this.#progressHistory = this.#progressHistory.filter((item) => item.projectId !== id);
    return structuredClone(existing);
  }
}

function compareValues(left, right, order, field) {
  if (left === right) return 0;
  if (left === null || left === undefined) return 1;
  if (right === null || right === undefined) return -1;
  if (field === 'priority') {
    const priorityRanks = { High: 1, Medium: 2, Low: 3 };
    const comparison = priorityRanks[left] - priorityRanks[right];
    return order === 'desc' ? -comparison : comparison;
  }
  const comparison = typeof left === 'number' && typeof right === 'number'
    ? left - right
    : String(left).localeCompare(String(right), undefined, { sensitivity: 'base' });
  return order === 'desc' ? -comparison : comparison;
}