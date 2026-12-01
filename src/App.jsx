import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import ConfigMissingScreen from './components/ConfigMissingScreen';
import ErrorBoundary from './components/ui/ErrorBoundary';
import Spinner from './components/ui/Spinner';
import { ToastProvider } from './components/ui/Toast';
import { AuthProvider } from './context/AuthContext';
import PublicLayout from './layouts/PublicLayout';
import { isSupabaseConfigured } from './lib/supabase';
import NotFoundPage from './pages/NotFoundPage';
import HomePage from './pages/public/HomePage';

const AdminPortalRoutes = lazy(() => import('./components/admin/AdminPortalRoutes'));

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}

function AdminRouteFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-cream">
      <Spinner size="lg" className="text-royal-500" label="Loading admin section" />
    </div>
  );
}

export default function App() {
  if (!isSupabaseConfigured) {
    return (
      <ErrorBoundary>
        <ConfigMissingScreen />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <ScrollToTop />
            <Routes>
              <Route element={<PublicLayout />}>
                <Route path="/" element={<HomePage />} />
              </Route>

              <Route
                path="/admin/*"
                element={
                  <Suspense fallback={<AdminRouteFallback />}>
                    <AdminPortalRoutes />
                  </Suspense>
                }
              />

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}
