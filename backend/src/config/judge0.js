export class Judge0ConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'Judge0ConfigurationError';
    this.code = 'JUDGE0_CONFIGURATION_INVALID';
  }
}

export function readJudge0Config(environment = process.env) {
  const apiUrl = environment.JUDGE0_API_URL?.trim();
  const apiKey = environment.JUDGE0_API_KEY?.trim();
  const apiHost = environment.JUDGE0_API_HOST?.trim();

  if (!apiUrl) {
    if (apiKey || apiHost) {
      throw new Judge0ConfigurationError('JUDGE0_API_KEY and JUDGE0_API_HOST require JUDGE0_API_URL.');
    }
    return null;
  }

  try {
    const url = new URL(apiUrl);
    const localHttp = url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (
      (!['https:', 'http:'].includes(url.protocol) || (url.protocol === 'http:' && !localHttp))
      || url.username
      || url.password
      || url.pathname !== '/'
      || url.search
      || url.hash
    ) throw new Error();
    if (apiHost && /[\r\n]/.test(apiHost)) throw new Error();
    return Object.freeze({ apiUrl: url.origin, apiKey: apiKey || '', apiHost: apiHost || '' });
  } catch {
    throw new Judge0ConfigurationError(
      'JUDGE0_API_URL must be an HTTPS origin (or a localhost HTTP origin) without credentials, path, query, or fragment.',
    );
  }
}
