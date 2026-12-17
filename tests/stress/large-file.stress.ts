import { type ChildProcess, spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { finished } from 'node:stream/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * Sobe o servidor compilado (dist/server.js) num processo com o heap do Node limitado,
 * importando um CSV gerado muito maior que esse limite. Se o arquivo fosse carregado
 * inteiro na memória, o processo morreria por falta de memória antes de subir.
 */
const FILE_SIZE_MB = Number(process.env.STRESS_FILE_MB ?? 150);
const HEAP_LIMIT_MB = 64;
const PROJECT_ROOT = path.resolve(__dirname, '../..');

const PLANTED_WINS = [
  { year: 2000, producer: 'Stress Fast' },
  { year: 1901, producer: 'Stress Slow' },
  { year: 2001, producer: 'Stress Fast' },
  { year: 2098, producer: 'Stress Slow' },
];

let tempDir: string;
let csvFile: string;
let generatedRows = 0;
let server: ChildProcess | undefined;

async function generateCsv(filePath: string, targetBytes: number): Promise<number> {
  const out = fs.createWriteStream(filePath);
  const write = async (line: string): Promise<void> => {
    if (!out.write(line)) {
      await once(out, 'drain');
    }
  };

  await write('year;title;studios;producers;winner\n');
  let rows = 0;
  const plantEvery = Math.floor(targetBytes / 100 / PLANTED_WINS.length);
  let planted = 0;

  while (out.bytesWritten + out.writableLength < targetBytes || planted < PLANTED_WINS.length) {
    const win = rows > 0 && rows % plantEvery === 0 ? PLANTED_WINS[planted] : undefined;
    if (win) {
      planted += 1;
      await write(`${win.year};Planted Winner ${planted};Stress Studio;${win.producer};yes\n`);
    } else {
      const year = 1900 + (rows % 200);
      await write(
        `${year};Stress Movie ${rows};Studio ${rows % 97}, Studio ${rows % 13};` +
          `Producer ${rows % 50_000} and Co Producer ${rows % 7_919};\n`,
      );
    }
    rows += 1;
  }

  out.end();
  await finished(out);
  return rows;
}

async function freePort(): Promise<number> {
  const probe = net.createServer().listen(0);
  await once(probe, 'listening');
  const { port } = probe.address() as net.AddressInfo;
  probe.close();
  return port;
}

async function startServer(port: number): Promise<void> {
  server = spawn(process.execPath, [`--max-old-space-size=${HEAP_LIMIT_MB}`, 'dist/server.js'], {
    cwd: PROJECT_ROOT,
    env: { ...process.env, CSV_FILE_PATH: csvFile, PORT: String(port) },
  });

  let output = '';
  await new Promise<void>((resolve, reject) => {
    const onData = (chunk: Buffer): void => {
      output += chunk.toString();
      if (output.includes('Servidor em')) {
        resolve();
      }
    };
    server?.stdout?.on('data', onData);
    server?.stderr?.on('data', onData);
    server?.once('exit', (code, signal) => {
      reject(new Error(`Servidor encerrou antes de subir (código ${code}, sinal ${signal}).\n${output}`));
    });
  });
}

describe(`Importação de um CSV de ${FILE_SIZE_MB} MB com heap limitado a ${HEAP_LIMIT_MB} MB`, () => {
  let baseUrl: string;

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'golden-raspberry-stress-'));
    csvFile = path.join(tempDir, 'large.csv');
    generatedRows = await generateCsv(csvFile, FILE_SIZE_MB * 1024 * 1024);

    const port = await freePort();
    await startServer(port);
    baseUrl = `http://localhost:${port}`;
  });

  afterAll(() => {
    server?.kill();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('sobe e calcula os intervalos corretos', async () => {
    const response = await fetch(`${baseUrl}/producers/award-intervals`);

    expect(response.status).toBe(200);
    expect(await response.json()).toStrictEqual({
      min: [{ producer: 'Stress Fast', interval: 1, previousWin: 2000, followingWin: 2001 }],
      max: [{ producer: 'Stress Slow', interval: 197, previousWin: 1901, followingWin: 2098 }],
    });
  });

  it('importa todas as linhas geradas', async () => {
    const response = await fetch(`${baseUrl}/imports/latest`);
    const report = (await response.json()) as { summary: Record<string, number> };

    expect(report.summary).toStrictEqual({
      totalRows: generatedRows,
      importedRows: generatedRows,
      skippedRows: 0,
      warnings: 0,
    });
  });
});
