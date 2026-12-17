import { useEffect, useState } from 'react';
import TrackerPage from '../components/TrackerPage.jsx';
import { api } from '../services/api.js';
import { getGoalsTrackerConfig } from '../utils/trackerConfig.js';

export default function DailyGoalsPage() {
  const [schema, setSchema] = useState({ checking: true, priorityAvailable: false, prioritySortingAvailable: false, error: '' });
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;
    setSchema({ checking: true, priorityAvailable: false, prioritySortingAvailable: false, error: '' });
    api.records.capabilities('goals')
      .then((capabilities) => {
        if (active) setSchema({
          checking: false,
          priorityAvailable: Boolean(capabilities.priorityAvailable),
          prioritySortingAvailable: Boolean(capabilities.prioritySortingAvailable),
          error: '',
        });
      })
      .catch((error) => {
        if (active) {
          setSchema({
            checking: false,
            priorityAvailable: false,
            prioritySortingAvailable: false,
            error: error instanceof Error ? error.message : 'Goal priority support could not be verified.',
          });
        }
      });
    return () => { active = false; };
  }, [retryKey]);

  return (
    <>
      {schema.checking
        ? <p className="notice" role="status">Checking database support for goal priorities…</p>
        : schema.error
          ? <p className="notice notice-error" role="alert">Goal priority support could not be verified, so priority controls are hidden. {schema.error} <button className="text-button" onClick={() => setRetryKey((key) => key + 1)} type="button">Retry</button></p>
          : !schema.priorityAvailable && <p className="notice" role="status">Goal priority is not offered until its database column is available. Goals and completion tracking remain usable.</p>}
      <TrackerPage collection="goals" config={getGoalsTrackerConfig(schema.priorityAvailable, schema.prioritySortingAvailable)} />
    </>
  );
}