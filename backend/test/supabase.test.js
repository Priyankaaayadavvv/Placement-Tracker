import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createSupabaseClientFactory, readSupabaseConfig, SupabaseConfigurationError } from '../src/config/supabase.js';
import { SupabaseRepository } from '../src/repositories/SupabaseRepository.js';
import { createSupabaseRepositoryFactory } from '../src/repositories/supabaseRepositoryFactory.js';

const userId = '12345678-1234-4234-8234-123456789012';

test('Supabase configuration requires only a URL and publishable key', () => {
  assert.throws(
    () => readSupabaseConfig({}),
    (error) => error instanceof SupabaseConfigurationError
      && error.message.includes('SUPABASE_URL')
      && error.message.includes('SUPABASE_PUBLISHABLE_KEY'),
  );

  const parsed = readSupabaseConfig({
    SUPABASE_URL: 'https://project-ref.supabase.co/',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key',
  });
  assert.deepEqual(parsed, { url: 'https://project-ref.supabase.co', publishableKey: 'sb_publishable_test_key' });
  assert.throws(() => readSupabaseConfig({ SUPABASE_URL: 'file:///tmp/project', SUPABASE_PUBLISHABLE_KEY: 'test' }), SupabaseConfigurationError);
  assert.throws(() => readSupabaseConfig({
    SUPABASE_URL: 'https://project-ref.supabase.co/auth/v1',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key',
  }), SupabaseConfigurationError);
});

test('request-scoped Supabase client uses only the publishable key and supplied user JWT', () => {
  let clientArguments;
  const createClientMock = (...args) => {
    clientArguments = args;
    return { mocked: true };
  };
  const clientFactory = createSupabaseClientFactory({ url: 'https://project-ref.supabase.co', publishableKey: 'sb_publishable_test_key' }, createClientMock);
  const client = clientFactory('verified-user-access-token');

  assert.deepEqual(client, { mocked: true });
  assert.equal(clientArguments[0], 'https://project-ref.supabase.co');
  assert.equal(clientArguments[1], 'sb_publishable_test_key');
  assert.equal(clientArguments[2].global.headers.Authorization, 'Bearer verified-user-access-token');
  assert.equal(clientArguments[2].auth.persistSession, false);
  assert.equal(clientArguments[2].auth.autoRefreshToken, false);
});

function createQueryClient(queryError = null) {
  const calls = [];
  let payload;
  const query = {
    select(columns, options) { calls.push(['select', columns, options]); return this; },
    eq(field, value) { calls.push(['eq', field, value]); return this; },
    or(filters) { calls.push(['or', filters]); return this; },
    order(field, options) { calls.push(['order', field, options]); return this; },
    range(from, to) { calls.push(['range', from, to]); return this; },
    limit(value) { calls.push(['limit', value]); return this; },
    insert(value) { payload = value; calls.push(['insert', value]); return this; },
    update(value) { payload = value; calls.push(['update', value]); return this; },
    delete() { calls.push(['delete']); return this; },
    maybeSingle() { return Promise.resolve({ data: null, error: null }); },
    single() { return Promise.resolve({ data: { ...payload, id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', created_at: '2026-12-04T00:00:00.000Z', updated_at: '2026-12-04T00:00:00.000Z' }, error: null }); },
    then(resolve, reject) { return Promise.resolve({ data: [], count: 0, error: queryError }).then(resolve, reject); },
  };
  return {
    calls,
    client: { from(table) { calls.push(['from', table]); return query; } },
    insertedPayload: () => payload,
  };
}

test('Supabase repository maps schema fields and scopes every data operation to its verified owner', async () => {
  const fake = createQueryClient();
  const repositories = createSupabaseRepositoryFactory()(fake.client, userId);
  assert.deepEqual(Object.keys(repositories), ['problems', 'goals', 'projects', 'internships']);

  const project = repositories.projects;
  await project.list({ filters: { status: 'In Progress' }, search: 'Prepboard', searchFields: ['name', 'techStack'] });
  assert.ok(fake.calls.some((call) => call[0] === 'eq' && call[1] === 'user_id' && call[2] === userId));
  const orCall = fake.calls.find((call) => call[0] === 'or');
  assert.match(orCall[1], /tech_stack\.ilike/);

  const projectPage = await project.listPage({
    filters: { status: 'Planning' },
    sortBy: 'name',
    sortOrder: 'desc',
    limit: 10,
    offset: 20,
  });
  assert.deepEqual(projectPage, { items: [], count: 0 });
  assert.ok(fake.calls.some((call) => call[0] === 'order' && call[1] === 'name' && call[2].ascending === false));
  assert.ok(fake.calls.some((call) => call[0] === 'range' && call[1] === 20 && call[2] === 29));

  const inserted = await project.insert({
    name: 'API test project',
    techStack: 'Node.js',
    status: 'Planning',
    progress: 10,
    user_id: '99999999-9999-4999-8999-999999999999',
    id: 'forged-id',
  });
  assert.equal(fake.insertedPayload().user_id, userId);
  assert.equal(fake.insertedPayload().tech_stack, 'Node.js');
  assert.equal(fake.insertedPayload().id, undefined);
  assert.equal(inserted.user_id, undefined);
  assert.equal(inserted.techStack, 'Node.js');

  await project.findById('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
  await project.update('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', { name: 'Updated', status: 'In Progress', progress: 55 });
  await project.delete('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');
  await project.listProgressHistory();
  const ownerFilters = fake.calls.filter((call) => call[0] === 'eq' && call[1] === 'user_id');
  assert.equal(ownerFilters.length, 6);
});

test('Supabase PostgREST missing-table and missing-column errors are identified as schema updates', async () => {
  for (const databaseCode of ['PGRST204', 'PGRST205', '42703', '42P01']) {
    const fake = createQueryClient({ code: databaseCode });
    const repository = new SupabaseRepository({ client: fake.client, userId, collection: 'projects' });
    await assert.rejects(repository.listProgressHistory(), (error) => (
      error.status === 503
      && error.code === 'DATABASE_SCHEMA_UPDATE_REQUIRED'
      && error.databaseCode === databaseCode
    ));
  }
});

test('Supabase schema capability checks use a user-scoped read and report missing columns explicitly', async () => {
  const available = createQueryClient();
  const repository = new SupabaseRepository({ client: available.client, userId, collection: 'internships' });
  assert.equal(await repository.hasColumns(['location', 'workMode']), true);
  assert.ok(available.calls.some((call) => call[0] === 'select' && call[1] === 'location,work_mode'));
  assert.ok(available.calls.some((call) => call[0] === 'eq' && call[1] === 'user_id' && call[2] === userId));
  assert.ok(available.calls.some((call) => call[0] === 'limit' && call[1] === 0));

  const missing = createQueryClient({ code: 'PGRST204' });
  const missingRepository = new SupabaseRepository({ client: missing.client, userId, collection: 'goals' });
  assert.equal(await missingRepository.hasColumns(['priority']), false);
  assert.equal(await missingRepository.hasColumns(['priority', 'priorityRank']), false);
  await assert.rejects(missingRepository.hasColumns(['notAField']), TypeError);
});

test('migration creates required tables and ownership RLS policies', async () => {
  const migration = await readFile(new URL('../../supabase/migrations/20261204000100_initial_schema.sql', import.meta.url), 'utf8');
  const tables = ['profiles', 'dsa_problems', 'daily_goals', 'projects', 'internship_applications'];
  for (const table of tables) {
    assert.match(migration, new RegExp(`create table if not exists public\\.${table}`));
    assert.match(migration, new RegExp(`alter table public\\.${table} enable row level security`));
  }
  assert.match(migration, /references auth\.users \(id\) on delete cascade/);
  assert.match(migration, /using \(\(select auth\.uid\(\)\) = user_id\)/);
  assert.match(migration, /with check \(\(select auth\.uid\(\)\) = user_id\)/);
  assert.match(migration, /on_auth_user_created/);
  assert.match(migration, /create trigger .*set_updated_at/);
});

test('Phase 7 migration stores goal priorities and user-scoped project progress history', async () => {
  const migration = await readFile(new URL('../../supabase/migrations/20261205000100_phase7_productivity.sql', import.meta.url), 'utf8');
  assert.match(migration, /add column priority text not null default 'Medium'/);
  assert.match(migration, /priority_rank smallint generated always/);
  assert.match(migration, /create table public\.project_progress_history/);
  assert.match(migration, /to_regclass\('public\.project_progress_history'\) is not null/);
  assert.match(migration, /raise exception 'public\.project_progress_history already exists/);
  assert.match(migration, /enable row level security/);
  assert.match(migration, /using \(\(select auth\.uid\(\)\) = user_id\)/);
  assert.match(migration, /after insert or update of progress on public\.projects/);
  assert.match(migration, /security definer/);
  assert.match(migration, /set search_path = pg_catalog, pg_temp/);
  assert.match(migration, /revoke all privileges on function public\.record_project_progress_change\(\) from public, anon, authenticated/);
});

test('internship extension migration is additive, owner-RLS preserving, and guarded against partial state', async () => {
  const migration = await readFile(new URL('../../supabase/migrations/20261206000100_phase7_internship_details.sql', import.meta.url), 'utf8');
  assert.match(migration, /target_table regclass := to_regclass\('public\.internship_applications'\)/);
  assert.match(migration, /relrowsecurity/);
  assert.match(migration, /one or more Phase 7 internship columns already exist/i);
  assert.match(migration, /where status is null[\s\S]*'Rejected'/);
  for (const column of ['job_description', 'location', 'work_mode', 'stipend_amount', 'stipend_currency']) {
    assert.match(migration, new RegExp(`add column ${column}`));
  }
  assert.match(migration, /stipend_amount numeric\(12, 2\)/);
  assert.match(migration, /stipend_amount is not null and stipend_amount >= 0 and stipend_currency ~ '\^\[A-Z\]\{3\}\$'/);
  assert.match(migration, /'Withdrawn'/);
  assert.match(migration, /drop constraint internship_applications_status_check/);
  assert.doesNotMatch(migration, /\b(drop\s+table|delete\s+from|truncate)\b/i);
  assert.equal((migration.match(/\bdrop\s+constraint\b/gi) ?? []).length, 1);
});