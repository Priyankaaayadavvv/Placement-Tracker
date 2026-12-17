import { HttpError } from '../utils/HttpError.js';

export function errorHandler(error, request, response, next) {
  if (response.headersSent) return next(error);

  let status = error.status ?? 500;
  let code = error.code ?? 'INTERNAL_SERVER_ERROR';
  let message = status >= 500 && !error.expose ? 'An unexpected server error occurred.' : error.message;
  let details = error.details;

  if (error.type === 'entity.too.large') {
    status = 413;
    code = 'PAYLOAD_TOO_LARGE';
    message = 'Request body exceeds the 100 KB limit.';
    details = undefined;
  } else if (error.type === 'entity.parse.failed') {
    status = 400;
    code = 'INVALID_JSON';
    message = 'Request body contains invalid JSON.';
    details = undefined;
  }

  if (status >= 500) {
    console.error({
      requestId: request.id,
      errorName: error.name,
      code,
      ...(error.databaseCode ? { databaseCode: error.databaseCode } : {}),
    });
  }
  const errorBody = { code, message };
  if (details) errorBody.details = details;

  return response.status(status).json({
    success: false,
    error: errorBody,
    requestId: request.id,
  });
}