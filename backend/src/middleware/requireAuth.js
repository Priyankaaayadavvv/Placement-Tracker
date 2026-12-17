import { HttpError } from '../utils/HttpError.js';

export function createRequireAuth(createClientForToken) {
  return async function requireAuth(request, response, next) {
    const authorization = request.get('authorization') ?? '';
    const match = authorization.match(/^Bearer\s+([^\s]+)$/i);
    if (!match) return next(new HttpError(401, 'AUTH_REQUIRED', 'A valid bearer token is required.'));

    const accessToken = match[1];
    try {
      const supabase = createClientForToken(accessToken);
      const { data, error } = await supabase.auth.getUser(accessToken);
      if (error || !data?.user?.id) {
        return next(new HttpError(401, 'INVALID_TOKEN', 'The bearer token is invalid or expired.'));
      }

      request.user = Object.freeze({ id: data.user.id, email: data.user.email ?? null });
      request.supabase = supabase;
      return next();
    } catch {
      return next(new HttpError(503, 'AUTH_SERVICE_UNAVAILABLE', 'Supabase Auth could not be reached. Try again later.'));
    }
  };
}