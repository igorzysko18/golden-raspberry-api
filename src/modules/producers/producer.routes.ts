import { Router } from 'express';
import { methodNotAllowed } from '../../shared/http/errors';
import type { ProducerController } from './producer.controller';

export function createProducerRouter(controller: ProducerController): Router {
  const router = Router();
  router.route('/award-intervals').get(controller.getAwardIntervals).all(methodNotAllowed('GET'));
  return router;
}
