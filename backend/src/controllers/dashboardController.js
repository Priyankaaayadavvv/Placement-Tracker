export function createDashboardController() {
  return {
    async summary(request, response) {
      response.json({
        success: true,
        data: await request.services.dashboard.getSummary(request.query.date, request.query.timezone ?? 'UTC'),
      });
    },
  };
}