export function createAnalyticsController() {
  return {
    async overview(request, response) {
      response.json({
        success: true,
        data: await request.services.analytics.getOverview(
          request.query.date ?? new Date().toISOString().slice(0, 10),
          request.query.timezone ?? 'UTC',
        ),
      });
    },
    async dsa(request, response) {
      response.json({
        success: true,
        data: await request.services.analytics.getDsa(
          request.query.date ?? new Date().toISOString().slice(0, 10),
          request.query.timezone ?? 'UTC',
        ),
      });
    },
    async goals(request, response) {
      response.json({ success: true, data: await request.services.analytics.getGoals(request.query.date ?? new Date().toISOString().slice(0, 10)) });
    },
    async internships(request, response) {
      response.json({
        success: true,
        data: await request.services.analytics.getInternships(request.query.date ?? new Date().toISOString().slice(0, 10)),
      });
    },
    async weeklyReport(request, response) {
      response.json({
        success: true,
        data: await request.services.analytics.getReport(
          'weekly',
          request.query.date ?? new Date().toISOString().slice(0, 10),
          request.query.timezone ?? 'UTC',
        ),
      });
    },
    async monthlyReport(request, response) {
      response.json({
        success: true,
        data: await request.services.analytics.getReport(
          'monthly',
          request.query.date ?? new Date().toISOString().slice(0, 10),
          request.query.timezone ?? 'UTC',
        ),
      });
    },
  };
}