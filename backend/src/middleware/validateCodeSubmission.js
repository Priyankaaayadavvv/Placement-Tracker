import { HttpError } from '../utils/HttpError.js';

const supportedLanguages = new Set(['c', 'cpp', 'java', 'python', 'javascript']);
const maximumSourceLength = 20000;
const maximumInputLength = 10000;

export function validateCodeSubmission(request, response, next) {
  const body = request.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return next(new HttpError(400, 'INVALID_BODY', 'Request body must be a JSON object.'));
  }

  const errors = [];
  if (!supportedLanguages.has(body.language)) {
    errors.push({ field: 'language', message: 'Choose C, C++, Java, Python, or JavaScript.' });
  }
  if (typeof body.sourceCode !== 'string' || !body.sourceCode.trim() || body.sourceCode.length > maximumSourceLength) {
    errors.push({ field: 'sourceCode', message: `sourceCode must contain 1-${maximumSourceLength} characters.` });
  }
  if (body.stdin !== undefined && (typeof body.stdin !== 'string' || body.stdin.length > maximumInputLength)) {
    errors.push({ field: 'stdin', message: `stdin must be a string no longer than ${maximumInputLength} characters.` });
  }
  const unknownFields = Object.keys(body).filter((field) => !['language', 'sourceCode', 'stdin'].includes(field));
  for (const field of unknownFields) errors.push({ field, message: `${field} is not an allowed field.` });

  if (errors.length) return next(new HttpError(400, 'VALIDATION_ERROR', 'The code submission is invalid.', errors));
  request.validatedCode = {
    language: body.language,
    sourceCode: body.sourceCode,
    stdin: body.stdin ?? '',
  };
  return next();
}
