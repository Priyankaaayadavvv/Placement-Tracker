import { createAnalyticsService } from '../services/analyticsService.js';
import { createDashboardService } from '../services/dashboardService.js';
import { createRecordService } from '../services/recordService.js';

export function createAttachUserServices(repositoryFactory) {
  return async function attachUserServices(request, response, next) {
    try {
      const repositories = await repositoryFactory(request.supabase, request.user.id);
      const recordService = createRecordService(repositories);
      const dashboard = createDashboardService(recordService);
      request.services = {
        record: recordService,
        dashboard,
        analytics: createAnalyticsService(recordService, dashboard),
      };
      return next();
    } catch (error) {
      return next(error);
    }
  };
}