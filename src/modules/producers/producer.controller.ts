import type { Request, Response } from 'express';
import type { AwardIntervalService } from './award-interval.service';

export class ProducerController {
  constructor(private readonly service: AwardIntervalService) {}

  getAwardIntervals = (_req: Request, res: Response): void => {
    res.status(200).json(this.service.getAwardIntervals());
  };
}
