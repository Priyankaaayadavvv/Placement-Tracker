import { createClient } from '@supabase/supabase-js';

export class SupabaseConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'SupabaseConfigurationError';
    this.code = 'SUPABASE_NOT_CONFIGURED';
  }
}

export function readSupabaseConfig(environment = process.env) {
  const urlValue = environment.SUPABASE_URL?.trim();
  const publishableKey = environment.SUPABASE_PUBLISHABLE_KEY?.trim();
  const missing = [];
  if (!urlValue) missing.push('SUPABASE_URL');
  if (!publishableKey) missing.push('SUPABASE_PUBLISHABLE_KEY');
  if (missing.length) {
    throw new SupabaseConfigurationError(
      `Supabase is not configured. Set ${missing.join(' and ')} in backend/.env. No in-memory fallback is enabled.`,
    );
  }

  let url;
  try {
    url = new URL(urlValue);
    if (
      !['http:', 'https:'].includes(url.protocol)
      || url.username
      || url.password
      || url.pathname !== '/'
      || url.search
      || url.hash
    ) throw new Error();
  } catch {
    throw new SupabaseConfigurationError('SUPABASE_URL must be a project origin without a path, query, or fragment.');
  }

  return Object.freeze({ url: url.origin, publishableKey });
}

export function createSupabaseClientFactory(supabaseConfig, clientCreator = createClient) {
  if (!supabaseConfig?.url || !supabaseConfig?.publishableKey) {
    throw new SupabaseConfigurationError('A Supabase URL and publishable key are required.');
  }

  return (accessToken) => clientCreator(supabaseConfig.url, supabaseConfig.publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: { Authorization: `Bearer ${accessToken}` },
    },
  });
}