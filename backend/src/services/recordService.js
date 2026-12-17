import { HttpError } from '../utils/HttpError.js';
import { isDateOnly } from '../utils/dateUtils.js';
import { recordSchemas } from '../utils/recordSchemas.js';

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validateInternshipStipend(record) {
  const amount = record.stipendAmount;
  const currency = record.stipendCurrency;
  if (amount !== undefined && amount !== null && !currency) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'A three-letter stipend currency code is required when a stipend amount is provided.', [
      { field: 'stipendCurrency', message: 'Provide a currency code such as USD or leave the stipend amount empty.' },
    ]);
  }
  if ((amount === undefined || amount === null) && currency) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'A stipend amount is required when a currency code is provided.', [
      { field: 'stipendAmount', message: 'Provide a stipend amount or clear the currency code.' },
    ]);
  }
}

export function createRecordService(repositories) {
  function getRepository(collection) {
    const repository = repositories[collection];
    if (!repository) throw new HttpError(404, 'RESOURCE_NOT_FOUND', 'The requested resource does not exist.');
    return repository;
  }

  function parseListOptions(collection, query) {
    const schema = recordSchemas[collection];
    const filters = {};
    for (const field of schema.filters) {
      if (query[field] === undefined || query[field] === '') continue;
      let value = query[field];
      if (field === 'completed') {
        if (!['true', 'false'].includes(value)) {
          throw new HttpError(400, 'INVALID_QUERY', 'completed must be true or false.');
        }
        value = value === 'true';
      }
      if (field === 'date' && !isDateOnly(value)) {
        throw new HttpError(400, 'INVALID_QUERY', 'date must use YYYY-MM-DD format.');
      }
      const rule = schema.fields[field];
      if (rule === 'string' && (typeof value !== 'string' || value.length > 200)) {
        throw new HttpError(400, 'INVALID_QUERY', `${field} must be a string no longer than 200 characters.`);
      }
      if (rule === 'string') value = value.trim();
      if (value === '') continue;
      if (Array.isArray(rule) && !rule.includes(value)) {
        throw new HttpError(400, 'INVALID_QUERY', `Unsupported ${field} filter value.`);
      }
      filters[field] = value;
    }

    if (query.q !== undefined && (typeof query.q !== 'string' || query.q.length > 200)) {
      throw new HttpError(400, 'INVALID_QUERY', 'q must be a string no longer than 200 characters.');
    }
    const sortBy = query.sortBy;
    if (sortBy !== undefined && !schema.sortFields.includes(sortBy)) {
      throw new HttpError(400, 'INVALID_QUERY', 'sortBy is not supported for this resource.');
    }
    const sortOrder = query.sortOrder ?? 'asc';
    if (!['asc', 'desc'].includes(sortOrder)) {
      throw new HttpError(400, 'INVALID_QUERY', 'sortOrder must be asc or desc.');
    }

    return {
      filters,
      search: query.q ?? '',
      searchFields: schema.searchFields,
      sortBy,
      sortOrder,
    };
  }

  async function prepareListOptions(collection, query) {
    const options = parseListOptions(collection, query);
    if (collection === 'goals' && ('priority' in options.filters)) {
      const priorityAvailability = await this.getFieldAvailability('goals', ['priority']);
      if (!priorityAvailability.priority) {
        throw new HttpError(503, 'DATABASE_SCHEMA_UPDATE_REQUIRED', 'Goal priority filters require the Phase 7 priority schema.');
      }
    }
    if (collection === 'goals' && options.sortBy === 'priority') {
      const prioritySortAvailability = await this.getFieldAvailability('goals', ['priority', 'priorityRank']);
      if (!prioritySortAvailability.priority || !prioritySortAvailability.priorityRank) {
        throw new HttpError(503, 'DATABASE_SCHEMA_UPDATE_REQUIRED', 'Goal priority sorting requires the complete Phase 7 priority schema.');
      }
    }
    if (collection !== 'internships') return options;

    const extendedFields = ['jobDescription', 'location', 'workMode', 'stipendAmount', 'stipendCurrency'];
    const extendedFilters = ['location', 'workMode'];
    const extendedSortFields = ['location', 'workMode', 'stipendAmount'];
    const requiresExtendedSchema = extendedFilters.some((field) => field in options.filters)
      || extendedSortFields.includes(options.sortBy);
    if (!requiresExtendedSchema && !options.search.trim()) return options;

    const availability = await this.getFieldAvailability('internships', extendedFields);
    const extendedAvailable = extendedFields.every((field) => availability[field]);
    if (requiresExtendedSchema && !extendedAvailable) {
      throw new HttpError(503, 'DATABASE_SCHEMA_UPDATE_REQUIRED', 'Extended internship filters and sorting require the approved internship schema update.');
    }
    if (!extendedAvailable) options.searchFields = ['company', 'role', 'notes'];
    return options;
  }

  function parsePageOptions(query) {
    const limitValue = query.limit ?? '25';
    const offsetValue = query.offset ?? '0';
    if (!/^\d+$/.test(String(limitValue)) || !/^\d+$/.test(String(offsetValue))) {
      throw new HttpError(400, 'INVALID_QUERY', 'limit and offset must be non-negative integers.');
    }
    const limit = Number(limitValue);
    const offset = Number(offsetValue);
    if (limit < 1 || limit > 100 || offset > 1000000) {
      throw new HttpError(400, 'INVALID_QUERY', 'limit must be between 1 and 100 and offset cannot exceed 1000000.');
    }
    return { limit, offset };
  }

  return {
    async list(collection, query) {
      return getRepository(collection).list(await this.prepareListOptions(collection, query));
    },
    async listPage(collection, query) {
      const repository = getRepository(collection);
      if (typeof repository.listPage !== 'function') {
        throw new HttpError(503, 'PAGINATION_UNAVAILABLE', 'Pagination is unavailable for this resource.');
      }
      return repository.listPage({
        ...await this.prepareListOptions(collection, query),
        ...parsePageOptions(query),
      });
    },
    async listProjectProgressHistory(options) {
      const repository = getRepository('projects');
      if (typeof repository.listProgressHistory !== 'function') {
        throw new HttpError(503, 'PROGRESS_HISTORY_UNAVAILABLE', 'Project progress history is unavailable.');
      }
      return repository.listProgressHistory(options);
    },
    async getProjectProgressHistory(options) {
      try {
        return { items: await this.listProjectProgressHistory(options), available: true };
      } catch (error) {
        if (error instanceof HttpError && error.code === 'DATABASE_SCHEMA_UPDATE_REQUIRED') {
          return { items: [], available: false };
        }
        throw error;
      }
    },
    async getFieldAvailability(collection, fields) {
      const repository = getRepository(collection);
      if (typeof repository.hasColumns !== 'function') {
        return Object.fromEntries(fields.map((field) => [field, true]));
      }
      const available = await repository.hasColumns(fields);
      return Object.fromEntries(fields.map((field) => [field, available]));
    },
    async getCapabilities(collection) {
      if (collection === 'goals') {
        const availability = await this.getFieldAvailability('goals', ['priority']);
        const sortAvailability = await this.getFieldAvailability('goals', ['priority', 'priorityRank']);
        return {
          priorityAvailable: availability.priority,
          prioritySortingAvailable: sortAvailability.priority && sortAvailability.priorityRank,
        };
      }
      if (collection === 'internships') {
        const fields = ['jobDescription', 'location', 'workMode', 'stipendAmount', 'stipendCurrency'];
        const availability = await this.getFieldAvailability('internships', fields);
        return { extendedFieldsAvailable: fields.every((field) => availability[field]) };
      }
      throw new HttpError(404, 'RESOURCE_NOT_FOUND', 'Schema capabilities are not available for this resource.');
    },
    prepareListOptions,
    async get(collection, id) {
      if (!uuidPattern.test(id)) throw new HttpError(400, 'INVALID_ID', 'The record ID must be a valid UUID.');
      const record = await getRepository(collection).findById(id);
      if (!record) throw new HttpError(404, 'RECORD_NOT_FOUND', 'The requested record was not found.');
      return record;
    },
    async create(collection, values) {
      const record = { ...values };
      if (collection === 'internships') validateInternshipStipend(record);
      if (collection === 'goals') {
        record.completed = record.completed ?? false;
        record.completedAt = record.completed ? (record.completedAt || new Date().toISOString()) : null;
      }
      return getRepository(collection).insert(record);
    },
    async update(collection, id, values) {
      if (!uuidPattern.test(id)) throw new HttpError(400, 'INVALID_ID', 'The record ID must be a valid UUID.');
      const repository = getRepository(collection);
      const existing = await repository.findById(id);
      if (!existing) throw new HttpError(404, 'RECORD_NOT_FOUND', 'The requested record was not found.');
      const updated = { ...existing, ...values };
      if (collection === 'internships') validateInternshipStipend(updated);
      if (collection === 'goals') {
        updated.completed = updated.completed ?? false;
        updated.completedAt = updated.completed ? (updated.completedAt || new Date().toISOString()) : null;
      }
      const record = await repository.update(id, updated);
      if (!record) throw new HttpError(404, 'RECORD_NOT_FOUND', 'The requested record was not found.');
      return record;
    },
    async delete(collection, id) {
      if (!uuidPattern.test(id)) throw new HttpError(400, 'INVALID_ID', 'The record ID must be a valid UUID.');
      const deleted = await getRepository(collection).delete(id);
      if (!deleted) throw new HttpError(404, 'RECORD_NOT_FOUND', 'The requested record was not found.');
      return deleted;
    },
    getRepository,
  };
}