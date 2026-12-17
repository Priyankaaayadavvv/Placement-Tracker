import { createClient } from '@supabase/supabase-js';

const environment = import.meta.env ?? {};
const supabaseUrl = environment.VITE_SUPABASE_URL?.trim();
const publishableKey = environment.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

let supabaseConfigError = '';
if (!supabaseUrl || !publishableKey) {
  supabaseConfigError = 'Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in frontend/.env.';
} else {
  try {
    const url = new URL(supabaseUrl);
    if (
      !['http:', 'https:'].includes(url.protocol)
      || url.username
      || url.password
      || url.pathname !== '/'
      || url.search
      || url.hash
    ) throw new Error();
  } catch {
    supabaseConfigError = 'VITE_SUPABASE_URL must be a project origin without a path, query, or fragment.';
  }
}

export { supabaseConfigError };

export const supabase = supabaseConfigError
  ? null
  : createClient(supabaseUrl, publishableKey, {
    auth: {
      autoRefreshToken: true,
      detectSessionInUrl: true,
      persistSession: true,
    },
  });
