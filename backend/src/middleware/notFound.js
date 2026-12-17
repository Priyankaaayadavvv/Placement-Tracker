import { HttpError } from '../utils/HttpError.js';

export function notFound(request, response, next) {
  next(new HttpError(404, 'ROUTE_NOT_FOUND', `No route matches ${request.method} ${request.path}.`));
}