import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './layouts/AppLayout.jsx';
import AnalyticsPage from './pages/AnalyticsPage.jsx';
import AuthPage from './pages/AuthPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import DailyGoalsPage from './pages/DailyGoalsPage.jsx';
import DsaTrackerPage from './pages/DsaTrackerPage.jsx';
import DsaProblemDetailPage from './pages/DsaProblemDetailPage.jsx';
import CodingPracticePage from './pages/CodingPracticePage.jsx';
import InternshipTrackerPage from './pages/InternshipTrackerPage.jsx';
import ProjectTrackerPage from './pages/ProjectTrackerPage.jsx';
import LandingPage from './pages/LandingPage.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { RecordsProvider } from './context/RecordsContext.jsx';
import RequireAuth from './components/RequireAuth.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/signup" element={<AuthPage mode="signup" />} />
          <Route element={<RequireAuth />}>
            <Route element={<RecordsProvider><AppLayout /></RecordsProvider>}>
              <Route path="dashboard" element={<DashboardPage />} />
              <Route path="dsa-tracker" element={<DsaTrackerPage />} />
              <Route path="dsa-tracker/:questionId" element={<DsaProblemDetailPage />} />
              <Route path="coding-practice" element={<CodingPracticePage />} />
              <Route path="daily-goals" element={<DailyGoalsPage />} />
              <Route path="project-tracker" element={<ProjectTrackerPage />} />
              <Route path="internship-tracker" element={<InternshipTrackerPage />} />
              <Route path="analytics" element={<AnalyticsPage />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}