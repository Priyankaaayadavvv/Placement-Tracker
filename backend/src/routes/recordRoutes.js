import { Router } from 'express';
import { createRecordController } from '../controllers/recordController.js';
import { validateRecord } from '../middleware/validateRecord.js';

export function createRecordRouter(collection) {
  const router = Router();
  const controller = createRecordController(collection);

  router.get('/capabilities', controller.capabilities);
  router.get('/', controller.list);
  router.get('/:id', controller.get);
  router.post('/', validateRecord(collection), controller.create);
  router.put('/:id', validateRecord(collection), controller.update);
  router.delete('/:id', controller.remove);
  return router;
}