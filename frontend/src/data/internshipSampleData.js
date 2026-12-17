import { dayOffset } from '../utils/dateUtils.js';

const samplePrefix = 'SAMPLE:PlacementTrack demo:';

export function createInternshipSampleRecords(today) {
  const referenceDate = new Date(`${today}T00:00:00`);
  return [
    { key: '1', company: 'Northstar Labs (SAMPLE)', role: 'Frontend Engineering Intern', status: 'Applied', applicationOffset: -9, followUpOffset: 3 },
    { key: '2', company: 'Cedarfield Systems (SAMPLE)', role: 'Software Engineering Intern', status: 'Assessment', applicationOffset: -7, followUpOffset: 1 },
    { key: '3', company: 'Bluepeak Studio (SAMPLE)', role: 'Product Engineering Intern', status: 'Interview', applicationOffset: -12, followUpOffset: 0 },
    { key: '4', company: 'Mosaic River Tech (SAMPLE)', role: 'Full Stack Intern', status: 'Selected', applicationOffset: -16, followUpOffset: 5 },
    { key: '5', company: 'Juniper Grid (SAMPLE)', role: 'Data Engineering Intern', status: 'Rejected', applicationOffset: -20, followUpOffset: null },
    { key: '6', company: 'Silverline Works (SAMPLE)', role: 'Backend Engineering Intern', status: 'Applied', applicationOffset: -3, followUpOffset: 6 },
  ].map(({ key, applicationOffset, followUpOffset, ...record }) => ({
    ...record,
    applicationDate: dayOffset(referenceDate, applicationOffset),
    applicationUrl: `https://example.com/sample-placementtrack-${key}`,
    followUpDate: followUpOffset === null ? '' : dayOffset(referenceDate, followUpOffset),
    notes: `${samplePrefix}${key} — Fictional demonstration record; safe to delete individually.`,
  }));
}

export function isPlacementTrackSampleRecord(record) {
  return typeof record.notes === 'string' && record.notes.startsWith(samplePrefix);
}
