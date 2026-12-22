import React, { Suspense, lazy } from 'react';
import { BrowserRouter, HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { IS_STATIC_DEMO } from './api/client';
import ErrorBoundary from './components/ErrorBoundary';
import Layout from './components/Layout';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import DevicesPage from './pages/DevicesPage';
import DiagnosisPage from './pages/DiagnosisPage';

// Code-splitting per le viste più pesanti (Recharts in Dashboard, Pannello Admin, Guida Admin, Esperto)
const ExpertPanelPage = lazy(() => import('./pages/ExpertPanelPage'));
const AdminPanelPage = lazy(() => import('./pages/AdminPanelPage'));
const AdminGuidePage = lazy(() => import('./pages/AdminGuidePage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const MessagesPage = lazy(() => import('./pages/MessagesPage'));

// Su GitHub Pages (statico) usa HashRouter così i link QR (#/diagnosi/4) e i refresh non danno mai 404
const Router = IS_STATIC_DEMO ? HashRouter : BrowserRouter;

function PageLoader() {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
      Caricamento modulo...
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <Router>
          <Layout>
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/dispositivi" element={<DevicesPage />} />
                <Route path="/diagnosi/:deviceId" element={<DiagnosisPage />} />
                <Route path="/esperto" element={<ExpertPanelPage />} />
                <Route path="/admin" element={<AdminPanelPage />} />
                <Route path="/admin/guida" element={<AdminGuidePage />} />
                <Route path="/messaggi" element={<MessagesPage />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </Layout>
        </Router>
      </AppProvider>
    </ErrorBoundary>
  );
}
