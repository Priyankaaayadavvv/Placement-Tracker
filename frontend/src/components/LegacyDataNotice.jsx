import { useEffect, useState } from 'react';
import { hasLegacyRecordStore, downloadLegacyRecordBackup } from '../services/recordStore.js';

export default function LegacyDataNotice() {
  const [available, setAvailable] = useState(false);
  const [error, setError] = useState('');
  const [downloaded, setDownloaded] = useState(false);

  useEffect(() => {
    try {
      setAvailable(hasLegacyRecordStore());
    } catch {
      setError('Older browser data could not be checked. It has not been changed.');
    }
  }, []);

  function exportData() {
    try {
      downloadLegacyRecordBackup();
      setDownloaded(true);
      setError('');
    } catch {
      setError('The browser data export failed. The stored data has not been changed.');
    }
  }

  if (!available && !error) return null;

  return (
    <aside aria-label="Older browser data" className="legacy-data-notice">
      <div>
        <strong>Older browser-saved records</strong>
        <p>
          {error || 'These records are not uploaded automatically. Download a backup before using your account data.'}
          {downloaded && ' Backup downloaded; the browser copy is still preserved.'}
        </p>
      </div>
      {available && <button className="button button-secondary" onClick={exportData} type="button">Download backup</button>}
    </aside>
  );
}
