import { HttpError } from '../utils/HttpError.js';
import { recordSchemas } from '../utils/recordSchemas.js';

const tableNames = {
  problems: 'dsa_problems',
  goals: 'daily_goals',
  projects: 'projects',
  internships: 'internship_applications',
};

const columnNames = {
  techStack: 'tech_stack',
  applicationDate: 'application_date',
  applicationUrl: 'application_url',
  followUpDate: 'follow_up_date',
  completedAt: 'completed_at',
  jobDescription: 'job_description',
  workMode: 'work_mode',
  stipendAmount: 'stipend_amount',
  stipendCurrency: 'stipend_currency',
  priorityRank: 'priority_rank',
};

function toColumn(field) {
  return columnNames[field] ?? field;
}

function toDatabaseRecord(collection, record) {
  const allowedFields = recordSchemas[collection].fields;
  return Object.fromEntries(Object.entries(record)
    .filter(([field]) => field in allowedFields)
    .map(([field, value]) => [toColumn(field), value]));
}

function toApiRecord(collection, row) {
  if (!row) return null;
  const output = { id: row.id };
  for (const field of Object.keys(recordSchemas[collection].fields)) {
    const column = toColumn(field);
    if (column in row) output[field] = row[column];
  }
  output.createdAt = row.created_at;
  output.updatedAt = row.updated_at;
  return output;
}

function safeSearchPattern(search) {
  const escaped = String(search).replace(/[\\%_*(),]/g, '\\$&');
  return `"%${escaped}%"`;
}

function addListConditions(query, { filters = {}, search = '', searchFields = [] } = {}) {
  for (const [field, value] of Object.entries(filters)) query = query.eq(toColumn(field), value);
  if (search.trim() && searchFields.length) {
    const searchFilters = searchFields.map((field) => `${toColumn(field)}.ilike.${safeSearchPattern(search)}`).join(',');
    query = query.or(searchFilters);
  }
  return query;
}

function raiseDatabaseError(error) {
  if (!error) return;
  const databaseCode = typeof error.code === 'string' ? error.code : null;
  const schemaUnavailable = ['42P01', '42703', 'PGRST204', 'PGRST205'].includes(databaseCode);
  const status = error.code === '23505' ? 409 : 503;
  const code = databaseCode === '23505'
    ? 'RECORD_CONFLICT'
    : schemaUnavailable
      ? 'DATABASE_SCHEMA_UPDATE_REQUIRED'
      : 'DATABASE_REQUEST_FAILED';
  const message = databaseCode === '23505'
    ? 'A record with the same unique value already exists.'
    : schemaUnavailable
      ? 'The database is missing a required schema update. Apply the pending Supabase migrations.'
      : 'The database request could not be completed.';
  const httpError = new HttpError(status, code, message);
  httpError.databaseCode = databaseCode;
  throw httpError;
}

export class SupabaseRepository {
  constructor({ client, userId, collection }) {
    if (!client || !userId || !tableNames[collection]) throw new TypeError('SupabaseRepository requires a client, user ID, and supported collection.');
    this.client = client;
    this.userId = userId;
    this.collection = collection;
    this.table = tableNames[collection];
  }

  async list({ filters = {}, search = '', searchFields = [], sortBy, sortOrder = 'asc' } = {}) {
    let query = this.client.from(this.table).select('*').eq('user_id', this.userId);
    query = addListConditions(query, { filters, search, searchFields });
    if (sortBy) {
      const sortColumn = this.collection === 'goals' && sortBy === 'priority' ? 'priority_rank' : toColumn(sortBy);
      query = query.order(sortColumn, { ascending: sortOrder === 'asc', nullsFirst: false }).order('id', { ascending: true });
    }
    const { data, error } = await query;
    raiseDatabaseError(error);
    return (data ?? []).map((row) => toApiRecord(this.collection, row));
  }

  async hasColumns(fields) {
    const allowedFields = recordSchemas[this.collection].fields;
    if (!Array.isArray(fields) || fields.some((field) => (
      !(field in allowedFields) && !(this.collection === 'goals' && field === 'priorityRank')
    ))) {
      throw new TypeError('Schema capability checks require supported collection fields.');
    }
    const columns = fields.map(toColumn).join(',');
    const { error } = await this.client.from(this.table)
      .select(columns)
      .eq('user_id', this.userId)
      .limit(0);
    if (['42703', 'PGRST204'].includes(error?.code)) return false;
    raiseDatabaseError(error);
    return true;
  }

  async listPage({ filters = {}, search = '', searchFields = [], sortBy, sortOrder = 'asc', limit, offset } = {}) {
    let query = this.client.from(this.table).select('*', { count: 'exact' }).eq('user_id', this.userId);
    query = addListConditions(query, { filters, search, searchFields });
    if (sortBy) {
      const sortColumn = this.collection === 'goals' && sortBy === 'priority' ? 'priority_rank' : toColumn(sortBy);
      query = query.order(sortColumn, { ascending: sortOrder === 'asc', nullsFirst: false });
    }
    query = query.order('id', { ascending: true }).range(offset, offset + limit - 1);
    const { data, error, count } = await query;
    raiseDatabaseError(error);
    return { items: (data ?? []).map((row) => toApiRecord(this.collection, row)), count: count ?? 0 };
  }

  async listProgressHistory({ from, to } = {}) {
    let query = this.client.from('project_progress_history')
      .select('id, project_id, previous_progress, new_progress, recorded_at')
      .eq('user_id', this.userId);
    if (from) query = query.gte('recorded_at', from);
    if (to) query = query.lt('recorded_at', to);
    const { data, error } = await query.order('recorded_at', { ascending: true });
    raiseDatabaseError(error);
    return (data ?? []).map((row) => ({
      id: row.id,
      projectId: row.project_id,
      previousProgress: row.previous_progress,
      newProgress: row.new_progress,
      recordedAt: row.recorded_at,
    }));
  }

  async findById(id) {
    const { data, error } = await this.client.from(this.table)
      .select('*').eq('id', id).eq('user_id', this.userId).maybeSingle();
    raiseDatabaseError(error);
    return toApiRecord(this.collection, data);
  }

  async insert(values) {
    const payload = { ...toDatabaseRecord(this.collection, values), user_id: this.userId };
    const { data, error } = await this.client.from(this.table).insert(payload).select('*').single();
    raiseDatabaseError(error);
    return toApiRecord(this.collection, data);
  }

  async update(id, values) {
    const payload = toDatabaseRecord(this.collection, values);
    const { data, error } = await this.client.from(this.table)
      .update(payload).eq('id', id).eq('user_id', this.userId).select('*').maybeSingle();
    raiseDatabaseError(error);
    return toApiRecord(this.collection, data);
  }

  async delete(id) {
    const { data, error } = await this.client.from(this.table)
      .delete().eq('id', id).eq('user_id', this.userId).select('*').maybeSingle();
    raiseDatabaseError(error);
    return toApiRecord(this.collection, data);
  }
}