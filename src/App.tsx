import { Component, useEffect, type ErrorInfo, type ReactNode } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { AppLayout } from '@/components/AppLayout';
import { DashboardPage } from '@/pages/DashboardPage';
import { DoctorNotesPage } from '@/pages/DoctorNotesPage';
import { EvaluationDashboardPage } from '@/pages/EvaluationDashboardPage';
import { LoginPage } from '@/pages/LoginPage';
import { ManualReviewQueuePage } from '@/pages/ManualReviewQueuePage';
import { MyMedicinesPage } from '@/pages/MyMedicinesPage';
import { NewCheckWizardPage } from '@/pages/NewCheckWizardPage';
import { SafetyReportPage } from '@/pages/SafetyReportPage';
import { getHomePathForRole, useAuthStore, type UserRole } from '@/store/authStore';
import { useDatasetStore } from '@/store/datasetStore';

function RoleGuard({
  allowedRoles,
  children,
}: {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}) {
  const user = useAuthStore((s) => s.user);
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (!allowedRoles.includes(user.role)) {
    return <Navigate to={getHomePathForRole(user.role)} replace />;
  }
  return <AppLayout>{children}</AppLayout>;
}

function DefaultRedirect() {
  const user = useAuthStore((s) => s.user);
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  return <Navigate to={getHomePathForRole(user.role)} replace />;
}

interface ErrorBoundaryState {
  error: Error | null;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('MedSafe render error:', error, info);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
          <div className="max-w-md w-full rounded-xl border border-red-200 bg-white p-6 shadow-sm space-y-3">
            <h1 className="text-base font-bold text-red-800">Something went wrong displaying this view</h1>
            <p className="text-xs text-slate-600">{this.state.error.message}</p>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  this.setState({ error: null });
                  window.location.assign('/dashboard');
                }}
                className="rounded-lg bg-medical-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-medical-700"
              >
                Return to Dashboard
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export function App() {
  const { initializeDatasets, error, initialized } = useDatasetStore();

  useEffect(() => {
    void initializeDatasets();
  }, [initializeDatasets]);

  return (
    <AppErrorBoundary>
      <BrowserRouter>
      {error && !initialized && (
        <div className="bg-red-50 border-b border-red-200 px-4 py-3 text-xs text-red-800 flex items-center justify-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>Dataset load error: {error}</span>
        </div>
      )}

      <Routes>
        <Route path="/login" element={<LoginPage />} />

        {/* Doctor Routes */}
        <Route
          path="/dashboard"
          element={
            <RoleGuard allowedRoles={['doctor']}>
              <DashboardPage />
            </RoleGuard>
          }
        />
        <Route
          path="/check/new"
          element={
            <RoleGuard allowedRoles={['doctor']}>
              <NewCheckWizardPage />
            </RoleGuard>
          }
        />
        <Route
          path="/report/:id"
          element={
            <RoleGuard allowedRoles={['doctor']}>
              <SafetyReportPage />
            </RoleGuard>
          }
        />
        <Route
          path="/review-queue"
          element={
            <RoleGuard allowedRoles={['doctor']}>
              <ManualReviewQueuePage />
            </RoleGuard>
          }
        />
        <Route
          path="/evaluation"
          element={
            <RoleGuard allowedRoles={['doctor']}>
              <EvaluationDashboardPage />
            </RoleGuard>
          }
        />

        {/* Patient Routes */}
        <Route
          path="/my-medicines"
          element={
            <RoleGuard allowedRoles={['patient']}>
              <MyMedicinesPage />
            </RoleGuard>
          }
        />
        <Route
          path="/doctor-notes"
          element={
            <RoleGuard allowedRoles={['patient']}>
              <DoctorNotesPage />
            </RoleGuard>
          }
        />

        <Route path="*" element={<DefaultRedirect />} />
      </Routes>
    </BrowserRouter>
    </AppErrorBoundary>
  );
}

export default App;
