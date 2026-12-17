import { Router } from 'express';
import { methodNotAllowed } from '../../shared/http/errors';
import type { ImportController } from './import.controller';

export function createImportRouter(controller: ImportController): Router {
  const router = Router();
  router.route('/latest').get(controller.getLatest).all(methodNotAllowed('GET'));
  return router;
}
