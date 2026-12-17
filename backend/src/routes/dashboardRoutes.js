import { Router } from 'express';
import { createDashboardController } from '../controllers/dashboardController.js';

export function createDashboardRoutes() {
  const router = Router();
  router.get('/summary', createDashboardController().summary);
  return router;
}