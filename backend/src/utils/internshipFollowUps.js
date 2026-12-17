import { dateOffset } from './dateUtils.js';

const terminalStatuses = new Set(['Selected', 'Rejected', 'Withdrawn']);

export function classifyInternshipFollowUps(internships, date, windowDays = 14) {
  const endDate = dateOffset(date, windowDays);
  const active = internships.filter((item) => !terminalStatuses.has(item.status) && item.followUpDate);
  const byDate = (left, right) => left.followUpDate.localeCompare(right.followUpDate);

  return {
    overdue: active.filter((item) => item.followUpDate < date).sort(byDate),
    dueToday: active.filter((item) => item.followUpDate === date).sort(byDate),
    upcoming: active.filter((item) => item.followUpDate > date && item.followUpDate <= endDate).sort(byDate),
  };
}
