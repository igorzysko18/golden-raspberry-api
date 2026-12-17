import type { Request, Response } from 'express';
import { HttpError } from '../../shared/http/errors';
import type { ImportReportService } from './import-report.service';

export class ImportController {
  constructor(private readonly service: ImportReportService) {}

  getLatest = (_req: Request, res: Response): void => {
    const report = this.service.findLatest();
    if (!report) {
      throw new HttpError(404, 'IMPORT_NOT_FOUND', 'Nenhuma importação foi realizada.');
    }
    res.status(200).json(report);
  };
}
