import React, { Suspense, lazy, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';

// Layouts
import { AdminLayout } from './components/layout/AdminLayout';
import { EmployeeLayout } from './components/layout/EmployeeLayout';
import { PollLoadingScreen } from './components/ui/PollLoadingScreen';

// Lightweight Route Loading Fallback
const PageLoadingFallback: React.FC = () => <PollLoadingScreen />;

// Lazy Loaded Pages
const LoginPage = lazy(() => import('./pages/auth/LoginPage').then(m => ({ default: m.LoginPage })));
const AdminSignupPage = lazy(() => import('./pages/auth/AdminSignupPage').then(m => ({ default: m.AdminSignupPage })));

// Admin Pages
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard').then(m => ({ default: m.AdminDashboard })));
const AllPollsPage = lazy(() => import('./pages/admin/PollStatusPage').then(m => ({ default: m.AllPollsPage })));
const ActivePollsPage = lazy(() => import('./pages/admin/PollStatusPage').then(m => ({ default: m.ActivePollsPage })));
const ScheduledPollsPage = lazy(() => import('./pages/admin/PollStatusPage').then(m => ({ default: m.ScheduledPollsPage })));
const DraftPollsPage = lazy(() => import('./pages/admin/PollStatusPage').then(m => ({ default: m.DraftPollsPage })));
const ClosedPollsPage = lazy(() => import('./pages/admin/PollStatusPage').then(m => ({ default: m.ClosedPollsPage })));
const EmployeeManagement = lazy(() => import('./pages/admin/EmployeeManagement').then(m => ({ default: m.EmployeeManagement })));
const ActiveEmployeesPage = lazy(() => import('./pages/admin/EmployeeManagement').then(m => ({ default: m.ActiveEmployeesPage })));
const InactiveEmployeesPage = lazy(() => import('./pages/admin/EmployeeManagement').then(m => ({ default: m.InactiveEmployeesPage })));
const CreateEditPoll = lazy(() => import('./pages/admin/CreateEditPoll').then(m => ({ default: m.CreateEditPoll })));
const PollResultsPage = lazy(() => import('./pages/admin/PollResultsPage').then(m => ({ default: m.PollResultsPage })));
const AnalyticsPage = lazy(() => import('./pages/admin/AnalyticsPage').then(m => ({ default: m.AnalyticsPage })));
const NotificationsPage = lazy(() => import('./pages/admin/NotificationsPage').then(m => ({ default: m.NotificationsPage })));
const ReportsPage = lazy(() => import('./pages/admin/ReportsPage').then(m => ({ default: m.ReportsPage })));
const SettingsPage = lazy(() => import('./pages/admin/SettingsPage').then(m => ({ default: m.SettingsPage })));

// Employee Pages
const EmployeeDashboard = lazy(() => import('./pages/employee/EmployeeDashboard').then(m => ({ default: m.EmployeeDashboard })));
const EmployeeVotingPage = lazy(() => import('./pages/employee/EmployeeVotingPage').then(m => ({ default: m.EmployeeVotingPage })));
const EmployeeVotingHistory = lazy(() => import('./pages/employee/EmployeeVotingHistory').then(m => ({ default: m.EmployeeVotingHistory })));
const EmployeeNotifications = lazy(() => import('./pages/employee/EmployeeNotifications').then(m => ({ default: m.EmployeeNotifications })));

/**
 * Video-inspired brief splash screen with a circular iris wipe reveal
 * that unveils the themed workspace on initial load.
 */
const InitialIrisSplash: React.FC = () => {
  const { isLoading } = useAuth();
  const [phase, setPhase] = useState<'visible' | 'revealing' | 'done'>('visible');
  const [minDelayDone, setMinDelayDone] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setMinDelayDone(true);
      return;
    }
    const t = window.setTimeout(() => setMinDelayDone(true), 650);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!isLoading && minDelayDone && phase === 'visible') {
      setPhase('revealing');
      const doneTimer = window.setTimeout(() => setPhase('done'), 680);
      return () => window.clearTimeout(doneTimer);
    }
  }, [isLoading, minDelayDone, phase]);

  if (phase === 'done') return null;

  return (
    <div
      aria-hidden={phase === 'revealing'}
      className={`fixed inset-0 z-[120] pointer-events-none ${
        phase === 'revealing' ? 'animate-iris-out' : 'pointer-events-auto'
      }`}
    >
      <PollLoadingScreen subtitle="Team Polling Workspace" />
    </div>
  );
};

const ProtectedRoute: React.FC<{ allowedRole: 'admin' | 'employee'; children: React.ReactNode }> = ({
  allowedRole,
  children,
}) => {
  const { isAuthenticated, role, isLoading } = useAuth();

  if (isLoading) {
    return <PollLoadingScreen subtitle="Verifying your session..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (role !== allowedRole) {
    return <Navigate to={role === 'admin' ? '/admin' : '/employee'} replace />;
  }

  return <>{children}</>;
};

const RootRedirect: React.FC = () => {
  const { isAuthenticated, role, isLoading } = useAuth();

  if (isLoading) {
    return <PollLoadingScreen />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  return <Navigate to={role === 'admin' ? '/admin' : '/employee'} replace />;
};

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <InitialIrisSplash />
          <Suspense fallback={<PageLoadingFallback />}>
            <Routes>
              {/* Public Root & Login */}
              <Route path="/" element={<RootRedirect />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/login/admin_user_signup" element={<AdminSignupPage />} />
              <Route path="/login/admin" element={<Navigate to="/login/admin_user_signup" replace />} />

              {/* Admin Routes */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRole="admin">
                    <AdminLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<AdminDashboard />} />
                <Route path="employees" element={<EmployeeManagement />} />
                <Route path="employees/active" element={<ActiveEmployeesPage />} />
                <Route path="employees/inactive" element={<InactiveEmployeesPage />} />
                <Route path="departments" element={<Navigate to="/admin" replace />} />
                <Route path="polls" element={<AllPollsPage />} />
                <Route path="polls/all" element={<AllPollsPage />} />
                <Route path="polls/overview" element={<AllPollsPage />} />
                <Route path="polls/active" element={<ActivePollsPage />} />
                <Route path="polls/scheduled" element={<ScheduledPollsPage />} />
                <Route path="polls/draft" element={<DraftPollsPage />} />
                <Route path="polls/closed" element={<ClosedPollsPage />} />
                <Route path="polls/create" element={<CreateEditPoll />} />
                <Route path="results" element={<PollResultsPage />} />
                <Route path="analytics" element={<AnalyticsPage />} />
                <Route path="notifications" element={<NotificationsPage />} />
                <Route path="reports" element={<ReportsPage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>

              {/* Employee Routes */}
              <Route
                path="/employee"
                element={
                  <ProtectedRoute allowedRole="employee">
                    <EmployeeLayout />
                  </ProtectedRoute>
                }
              >
                <Route index element={<EmployeeDashboard />} />
                <Route path="polls/:id" element={<EmployeeVotingPage />} />
                <Route path="history" element={<EmployeeVotingHistory />} />
                <Route path="notifications" element={<EmployeeNotifications />} />
              </Route>

              {/* Fallback */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
