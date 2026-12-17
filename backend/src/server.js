import { createApp } from './app.js';
import { config } from './config/env.js';

let server;
try {
  server = createApp().listen(config.port, () => {
    console.info(`PlacementTrack API listening on port ${config.port} (${config.nodeEnv}).`);
  });
} catch (error) {
  if (error.code !== 'SUPABASE_NOT_CONFIGURED') throw error;
  console.error(error.message);
  process.exitCode = 1;
}

function shutdown(signal) {
  console.info(`${signal} received; closing API server.`);
  server.close((error) => {
    if (error) {
      console.error('API server shutdown failed.', error);
      process.exitCode = 1;
    }
  });
}

if (server) {
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}