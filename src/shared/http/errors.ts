import type { ErrorRequestHandler, RequestHandler, Response } from 'express';

export class HttpError extends Error {
  override readonly name = 'HttpError';

  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface ErrorBody {
  status: number;
  error: string;
  message: string;
}

function sendError(res: Response, status: number, error: string, message: string): void {
  const body: ErrorBody = { status, error, message };
  res.status(status).json(body);
}

export function methodNotAllowed(...allowedMethods: string[]): RequestHandler {
  const allow = allowedMethods.join(', ');
  return (req, res) => {
    res.set('Allow', allow);
    sendError(res, 405, 'METHOD_NOT_ALLOWED', `Método ${req.method} não permitido. Use: ${allow}.`);
  };
}

export const notFoundHandler: RequestHandler = (req, res) => {
  sendError(res, 404, 'NOT_FOUND', `Recurso ${req.method} ${req.path} não encontrado.`);
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  if (error instanceof HttpError) {
    sendError(res, error.status, error.code, error.message);
    return;
  }
  console.error('[http] Erro inesperado:', error);
  sendError(res, 500, 'INTERNAL_SERVER_ERROR', 'Erro interno no servidor.');
};
