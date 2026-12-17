import path from 'node:path';
import request from 'supertest';
import { afterEach } from 'vitest';
import { type Application, bootstrap, type BootstrapOptions } from '../../src/bootstrap';

export const OFFICIAL_CSV = path.resolve(__dirname, '../../data/movielist.csv');

export function fixture(fileName: string): string {
  return path.resolve(__dirname, '../fixtures', fileName);
}

const openApplications: Application[] = [];

afterEach(() => {
  openApplications.splice(0).forEach(({ db }) => db.close());
});

/** Sobe a aplicação completa (banco + importação + HTTP) a partir de um CSV. */
export async function startApp(csvFilePath: string, options?: BootstrapOptions): Promise<Application> {
  const application = await bootstrap(csvFilePath, options);
  openApplications.push(application);
  return application;
}

export async function getAwardIntervals(csvFilePath: string, options?: BootstrapOptions) {
  const { app } = await startApp(csvFilePath, options);
  return request(app).get('/producers/award-intervals');
}

export async function getLatestImport(csvFilePath: string, options?: BootstrapOptions) {
  const { app } = await startApp(csvFilePath, options);
  return request(app).get('/imports/latest');
}

export function interval(producer: string, previousWin: number, followingWin: number) {
  return { producer, interval: followingWin - previousWin, previousWin, followingWin };
}
