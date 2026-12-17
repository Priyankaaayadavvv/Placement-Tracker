const STORAGE_KEY = 'prepboard.records.v1';

export function hasLegacyRecordStore() {
  return window.localStorage.getItem(STORAGE_KEY) !== null;
}

export function downloadLegacyRecordBackup() {
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw === null) throw new Error('No older browser records were found.');

  const blob = new Blob([raw], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'placement-preparation-tracker-local-backup.json';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}