import { Router } from 'express';
import { createAnalyticsController } from '../controllers/analyticsController.js';

export function createAnalyticsRoutes() {
  const router = Router();
  const controller = createAnalyticsController();
  router.get('/overview', controller.overview);
  router.get('/dsa', controller.dsa);
  router.get('/goals', controller.goals);
  router.get('/internships', controller.internships);
  router.get('/reports/weekly', controller.weeklyReport);
  router.get('/reports/monthly', controller.monthlyReport);
  return router;
}