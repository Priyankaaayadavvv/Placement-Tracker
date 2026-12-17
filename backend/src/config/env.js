import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)) });

function parsePort(value) {
  const port = Number(value ?? 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }
  return port;
}

function parseFrontendOrigins(value) {
  const configuredOrigins = (value ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (!configuredOrigins.length) {
    throw new Error('FRONTEND_ORIGIN must contain at least one valid HTTP or HTTPS origin.');
  }

  try {
    return [...new Set(configuredOrigins.map((origin) => {
      const url = new URL(origin);
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error();
      return url.origin;
    }))];
  } catch {
    throw new Error('FRONTEND_ORIGIN must contain valid HTTP or HTTPS origins separated by commas.');
  }
}

const frontendOrigins = parseFrontendOrigins(process.env.FRONTEND_ORIGIN);
const nodeEnv = process.env.NODE_ENV ?? 'development';
const localCodeExecution = process.env.LOCAL_CODE_EXECUTION !== undefined
  ? process.env.LOCAL_CODE_EXECUTION.trim().toLowerCase() === 'true'
  : nodeEnv !== 'production';

export const config = Object.freeze({
  nodeEnv,
  port: parsePort(process.env.PORT),
  frontendOrigin: frontendOrigins[0],
  frontendOrigins,
  isProduction: nodeEnv === 'production',
  localCodeExecution,
});