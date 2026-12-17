import { Router } from 'express';

export const healthRoutes = Router();
healthRoutes.get('/', (request, response) => {
  response.json({ success: true, data: { status: 'ok', timestamp: new Date().toISOString() } });
});