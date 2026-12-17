import { HttpError } from '../utils/HttpError.js';

export function createCodeExecutionController(executionService) {
  return {
    status(request, response) {
      const status = typeof executionService.getStatus === 'function'
        ? executionService.getStatus()
        : { configured: executionService.isConfigured() };
      response.json({ success: true, data: status });
    },
    async execute(request, response) {
      if (!request.user?.id) throw new HttpError(401, 'AUTH_REQUIRED', 'A verified user session is required.');
      const result = await executionService.execute({ ...request.validatedCode, userId: request.user.id });
      response.json({ success: true, data: result });
    },
  };
}
