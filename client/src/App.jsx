import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import ErrorBoundary from './components/ErrorBoundary';
import Layout from './components/Layout';
import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import DevicesPage from './pages/DevicesPage';
import DiagnosisPage from './pages/DiagnosisPage';

// Code-splitting per le viste più pesanti (es. Recharts in Dashboard, Pannello Admin ed Esperto)
// così la scansione QR mobile di /diagnosi/:deviceId carica istantaneamente anche su 4G
const ExpertPanelPage = lazy(() => import('./pages/ExpertPanelPage'));
const AdminPanelPage = lazy(() => import('./pages/AdminPanelPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));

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
        <BrowserRouter>
          <Layout>
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/dispositivi" element={<DevicesPage />} />
                <Route path="/diagnosi/:deviceId" element={<DiagnosisPage />} />
                <Route path="/esperto" element={<ExpertPanelPage />} />
                <Route path="/admin" element={<AdminPanelPage />} />
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </Layout>
        </BrowserRouter>
      </AppProvider>
    </ErrorBoundary>
  );
}
