import express, { type Express } from 'express';
import type { DatabaseConnection } from './database/connection';
import { ImportReportRepository } from './modules/imports/import-report.repository';
import { ImportReportService } from './modules/imports/import-report.service';
import { ImportController } from './modules/imports/import.controller';
import { createImportRouter } from './modules/imports/import.routes';
import { AwardIntervalService } from './modules/producers/award-interval.service';
import { ProducerAwardRepository } from './modules/producers/producer-award.repository';
import { ProducerController } from './modules/producers/producer.controller';
import { createProducerRouter } from './modules/producers/producer.routes';
import { errorHandler, notFoundHandler } from './shared/http/errors';

/** Monta a aplicação HTTP sem abrir porta, para ser usada pelo servidor e pelos testes. */
export function createApp(db: DatabaseConnection): Express {
  const app = express();
  app.disable('x-powered-by');

  const producerController = new ProducerController(
    new AwardIntervalService(new ProducerAwardRepository(db)),
  );
  const importController = new ImportController(
    new ImportReportService(new ImportReportRepository(db)),
  );

  app.use('/producers', createProducerRouter(producerController));
  app.use('/imports', createImportRouter(importController));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
