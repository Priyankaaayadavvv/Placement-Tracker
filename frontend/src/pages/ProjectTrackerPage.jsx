import TrackerPage from '../components/TrackerPage.jsx';
import { trackerConfigs } from '../utils/trackerConfig.js';

export default function ProjectTrackerPage() {
  return <TrackerPage collection="projects" config={trackerConfigs.projects} />;
}