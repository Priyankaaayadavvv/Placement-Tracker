import { useState } from 'react';
import TrackerPage from '../components/TrackerPage.jsx';
import DsaQuestionBank from '../components/DsaQuestionBank.jsx';
import { trackerConfigs } from '../utils/trackerConfig.js';

export default function DsaTrackerPage() {
  const [showPersonalRecords, setShowPersonalRecords] = useState(false);
  return (
    <>
      <DsaQuestionBank />
      <details className="personal-dsa-records" onToggle={(event) => setShowPersonalRecords(event.currentTarget.open)}>
        <summary>Personal DSA records and legacy entries</summary>
        <p className="muted-copy">Your existing manually tracked problems and earlier question-bank records remain available here.</p>
        {showPersonalRecords && <TrackerPage collection="problems" config={{ ...trackerConfigs.problems, title: 'Personal DSA records' }} />}
      </details>
    </>
  );
}