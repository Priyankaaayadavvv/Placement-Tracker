import { HttpError } from './HttpError.js';
import { dateOffset, isDateOnly } from './dateUtils.js';

export function resolveTimeZone(value = 'UTC') {
  if (typeof value !== 'string' || value.length > 100) {
    throw new HttpError(400, 'INVALID_TIME_ZONE', 'timezone must be a valid IANA time zone.');
  }
  try {
    new Intl.DateTimeFormat('en', { timeZone: value }).format();
    return value;
  } catch {
    throw new HttpError(400, 'INVALID_TIME_ZONE', 'timezone must be a valid IANA time zone.');
  }
}

export function localDateForTimestamp(value, timeZone) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value: partValue }) => [type, partValue]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function periodRange(period, date) {
  if (!isDateOnly(date)) throw new HttpError(400, 'INVALID_QUERY', 'date must use YYYY-MM-DD format.');
  if (period === 'weekly') {
    const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay();
    const start = dateOffset(date, -((weekday + 6) % 7));
    return { start, end: dateOffset(start, 7), days: 7 };
  }
  if (period === 'monthly') {
    const start = `${date.slice(0, 7)}-01`;
    const currentMonth = new Date(`${start}T00:00:00.000Z`);
    currentMonth.setUTCMonth(currentMonth.getUTCMonth() + 1);
    const end = currentMonth.toISOString().slice(0, 10);
    const days = Math.round((Date.parse(`${end}T00:00:00.000Z`) - Date.parse(`${start}T00:00:00.000Z`)) / 86400000);
    return { start, end, days };
  }
  throw new HttpError(400, 'INVALID_PERIOD', 'The requested report period is not supported.');
}
