import { Router } from 'express';
import { createCodeExecutionController } from '../controllers/codeExecutionController.js';
import { validateCodeSubmission } from '../middleware/validateCodeSubmission.js';

export function createCodeRoutes(executionService) {
  const router = Router();
  const controller = createCodeExecutionController(executionService);
  router.get('/status', controller.status);
  router.post('/execute', validateCodeSubmission, controller.execute);
  return router;
}
