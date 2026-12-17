import { useEffect, useState } from 'react';
import TrackerPage from '../components/TrackerPage.jsx';
import { createInternshipSampleRecords, isPlacementTrackSampleRecord } from '../data/internshipSampleData.js';
import { api } from '../services/api.js';
import { localDateString } from '../utils/dateUtils.js';
import { getInternshipTrackerConfig } from '../utils/trackerConfig.js';

export default function InternshipTrackerPage() {
  const [refreshKey, setRefreshKey] = useState(0);
  const [addingSamples, setAddingSamples] = useState(false);
  const [sampleMessage, setSampleMessage] = useState('');
  const [sampleError, setSampleError] = useState('');
  const [schema, setSchema] = useState({ checking: true, extendedFieldsAvailable: false, error: '' });
  const [schemaRetryKey, setSchemaRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    setSchema({ checking: true, extendedFieldsAvailable: false, error: '' });
    api.records.capabilities('internships')
      .then((capabilities) => {
        if (active) setSchema({ checking: false, extendedFieldsAvailable: Boolean(capabilities.extendedFieldsAvailable), error: '' });
      })
      .catch((error) => {
        if (active) setSchema({
          checking: false,
          extendedFieldsAvailable: false,
          error: error instanceof Error ? error.message : 'Database support could not be verified.',
        });
      });
    return () => { active = false; };
  }, [schemaRetryKey]);

  async function addSampleRecords() {
    if (!window.confirm('Add fictional SAMPLE internship records to your account? They will be clearly labelled and can be deleted individually.')) return;
    setAddingSamples(true);
    setSampleMessage('');
    setSampleError('');
    let added = 0;
    try {
      const currentSamples = await api.records.list('internships', { search: 'SAMPLE:PlacementTrack demo' });
      const existingNotes = new Set(currentSamples.filter(isPlacementTrackSampleRecord).map((record) => record.notes));
      const samples = createInternshipSampleRecords(localDateString());
      for (const sample of samples) {
        if (existingNotes.has(sample.notes)) continue;
        await api.records.create('internships', sample);
        existingNotes.add(sample.notes);
        added += 1;
      }
      setSampleMessage(added
        ? `Added ${added} clearly labelled sample ${added === 1 ? 'record' : 'records'}.`
        : 'Your sample records are already present; no duplicates were added.');
    } catch (error) {
      setSampleError(added
        ? `${added} sample ${added === 1 ? 'record was' : 'records were'} saved before an error occurred. Your saved records are retained; retry to add only the missing samples. ${error instanceof Error ? error.message : ''}`
        : error instanceof Error ? error.message : 'Sample records could not be added.');
    } finally {
      setAddingSamples(false);
      if (added) setRefreshKey((current) => current + 1);
    }
  }

  return (
    <>
      {schema.checking
        ? <p className="notice" role="status">Checking database support for extended internship fields…</p>
        : schema.extendedFieldsAvailable
          ? <p className="notice" role="status">Extended internship fields are available in the database.</p>
          : <p className={schema.error ? 'notice notice-error' : 'notice schema-limit-notice'} role={schema.error ? 'alert' : 'status'}>
              {schema.error
                ? <>Database support could not be verified, so extended fields are hidden. {schema.error} <button className="text-button" onClick={() => setSchemaRetryKey((key) => key + 1)} type="button">Retry</button></>
                : 'The database does not yet contain the approved additive internship schema. Existing fields and records remain available; the extended fields and Withdrawn status are hidden.'}
            </p>}
      <section className="sample-record-tools" aria-labelledby="sample-record-title">
        <div>
          <h2 id="sample-record-title">Need example entries?</h2>
          <p>Add optional, fictional SAMPLE applications to your signed-in account. Existing sample entries are detected so retries do not duplicate them.</p>
        </div>
        <button className="button button-secondary" disabled={addingSamples} onClick={() => { void addSampleRecords(); }} type="button">
          {addingSamples ? 'Adding samples…' : 'Add sample applications'}
        </button>
      </section>
      {sampleMessage && <p className="notice" role="status">{sampleMessage}</p>}
      {sampleError && <p className="notice notice-error" role="alert">{sampleError}</p>}
      <TrackerPage key={refreshKey} collection="internships" config={getInternshipTrackerConfig(schema.extendedFieldsAvailable)} />
    </>
  );
}