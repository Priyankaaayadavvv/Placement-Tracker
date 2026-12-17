import cors from 'cors';
import express from 'express';
import { createSupabaseClientFactory, readSupabaseConfig } from './config/supabase.js';
import { createAttachUserServices } from './middleware/attachUserServices.js';
import { config } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { notFound } from './middleware/notFound.js';
import { createRequireAuth } from './middleware/requireAuth.js';
import { requestId } from './middleware/requestId.js';
import { createSupabaseRepositoryFactory } from './repositories/supabaseRepositoryFactory.js';
import { createAnalyticsRoutes } from './routes/analyticsRoutes.js';
import { createCodeRoutes } from './routes/codeRoutes.js';
import { createDashboardRoutes } from './routes/dashboardRoutes.js';
import { createDsaRoutes } from './routes/dsaRoutes.js';
import { healthRoutes } from './routes/healthRoutes.js';
import { createGoalsRoutes } from './routes/goalsRoutes.js';
import { createInternshipsRoutes } from './routes/internshipsRoutes.js';
import { createProjectsRoutes } from './routes/projectsRoutes.js';
import { readJudge0Config } from './config/judge0.js';
import { createCodeExecutionService } from './services/codeExecutionService.js';
import { createLocalCodeExecutionService } from './services/localCodeExecutionService.js';
import { HttpError } from './utils/HttpError.js';

function resolveDefaultCodeExecutionService() {
  const judge0Config = readJudge0Config();
  if (judge0Config) return createCodeExecutionService(judge0Config);
  if (config.localCodeExecution) return createLocalCodeExecutionService();
  return createCodeExecutionService(null);
}

export function createApp({
  frontendOrigin,
  frontendOrigins = config.frontendOrigins,
  supabaseClientFactory,
  repositoryFactory,
  codeExecutionService = resolveDefaultCodeExecutionService(),
} = {}) {
  const clientFactory = supabaseClientFactory ?? createSupabaseClientFactory(readSupabaseConfig());
  const repositoriesForUser = repositoryFactory ?? createSupabaseRepositoryFactory();
  const app = express();
  const requireAuth = createRequireAuth(clientFactory);
  const attachUserServices = createAttachUserServices(repositoriesForUser);
  const configuredOrigins = frontendOrigin === undefined ? frontendOrigins : [frontendOrigin];
  const allowedOrigins = new Set(Array.isArray(configuredOrigins) ? configuredOrigins : [configuredOrigins]);

  app.disable('x-powered-by');
  app.use(requestId);
  app.use(cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.has(origin)) return callback(null, true);
      return callback(new HttpError(403, 'CORS_ORIGIN_DENIED', 'This origin is not allowed to access the API.'));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    maxAge: 600,
  }));
  app.use(express.json({ limit: '100kb', strict: true }));

  app.use('/api/health', healthRoutes);
  app.use('/api/code', requireAuth, createCodeRoutes(codeExecutionService));
  app.use('/api/dashboard', requireAuth, attachUserServices, createDashboardRoutes());
  app.use('/api/dsa', requireAuth, attachUserServices, createDsaRoutes());
  app.use('/api/goals', requireAuth, attachUserServices, createGoalsRoutes());
  app.use('/api/projects', requireAuth, attachUserServices, createProjectsRoutes());
  app.use('/api/internships', requireAuth, attachUserServices, createInternshipsRoutes());
  app.use('/api/analytics', requireAuth, attachUserServices, createAnalyticsRoutes());
  app.use(notFound);
  app.use(errorHandler);

  return app;
}