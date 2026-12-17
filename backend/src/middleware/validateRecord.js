import { HttpError } from '../utils/HttpError.js';
import { isDateOnly } from '../utils/dateUtils.js';
import { recordSchemas } from '../utils/recordSchemas.js';

function validateValue(field, value) {
  if (value === undefined || value === null) return { valid: true, value };
  if (value === '') return { valid: true, value: ['date', 'url', 'timestamp', 'nonNegativeMoney'].includes(field) || Array.isArray(field) ? null : value };
  if (Array.isArray(field)) return { valid: field.includes(value), value };
  if (field === 'string') return typeof value === 'string' ? { valid: true, value: value.trim() } : { valid: false };
  if (field === 'date') return { valid: isDateOnly(value), value };
  if (field === 'currency') {
    if (typeof value !== 'string') return { valid: false };
    const currency = value.trim().toUpperCase();
    return { valid: currency === '' || /^[A-Z]{3}$/.test(currency), value: currency };
  }
  if (field === 'nonNegativeMoney') {
    const valid = typeof value === 'number'
      && Number.isFinite(value)
      && value >= 0
      && value <= 9999999999.99
      && Math.abs(value * 100 - Math.round(value * 100)) < 1e-8;
    return { valid, value };
  }
  if (field === 'url') {
    if (typeof value !== 'string') return { valid: false };
    try {
      const url = new URL(value);
      return { valid: ['http:', 'https:'].includes(url.protocol), value: url.toString() };
    } catch {
      return { valid: false };
    }
  }
  if (field === 'percentage') {
    return { valid: typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100, value };
  }
  if (field === 'boolean') return { valid: typeof value === 'boolean', value };
  if (field === 'timestamp') {
    return { valid: value === '' || (typeof value === 'string' && !Number.isNaN(Date.parse(value))), value: value === '' ? null : value };
  }
  return { valid: false };
}

export function validateRecord(collection) {
  return function recordValidationMiddleware(request, response, next) {
    const schema = recordSchemas[collection];
    const body = request.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return next(new HttpError(400, 'INVALID_BODY', 'Request body must be a JSON object.'));
    }

    const errors = [];
    const sanitized = {};
    for (const requiredField of schema.required) {
      if (body[requiredField] === undefined || body[requiredField] === null || body[requiredField] === '') {
        errors.push({ field: requiredField, message: `${requiredField} is required.` });
      }
    }

    for (const [fieldName, rule] of Object.entries(schema.fields)) {
      if (!(fieldName in body)) continue;
      const result = validateValue(rule, body[fieldName]);
      if (!result.valid) {
        errors.push({ field: fieldName, message: `${fieldName} has an invalid value.` });
      } else if (result.value !== undefined) {
        sanitized[fieldName] = result.value;
      }
    }

    const unknownFields = Object.keys(body).filter((field) => !(field in schema.fields));
    for (const field of unknownFields) {
      errors.push({ field, message: `${field} is not an allowed field.` });
    }

    if (errors.length) {
      return next(new HttpError(400, 'VALIDATION_ERROR', 'The request contains invalid fields.', errors));
    }
    request.validatedRecord = sanitized;
    return next();
  };
}