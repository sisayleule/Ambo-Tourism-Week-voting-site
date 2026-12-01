import { lazy, Suspense, useEffect } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AdminAuthProvider } from '../../context/AdminAuthContext';
import AdminLayout from '../../layouts/AdminLayout';
import NotFoundPage from '../../pages/NotFoundPage';
import Spinner from '../ui/Spinner';
import AdminGuard from './AdminGuard';

const AdminLoginPage = lazy(() => import('../../pages/admin/AdminLoginPage'));
const AdminDashboardPage = lazy(() => import('../../pages/admin/AdminDashboardPage'));
const AdminContestantsPage = lazy(() => import('../../pages/admin/AdminContestantsPage'));
const AdminVotingPage = lazy(() => import('../../pages/admin/AdminVotingPage'));
const AdminResultsPage = lazy(() => import('../../pages/admin/AdminResultsPage'));

function AdminPageFallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <Spinner size="lg" className="text-royal-500" label="Loading admin page" />
    </div>
  );
}

export default function AdminPortalRoutes() {
  useEffect(() => {
    const existing = document.querySelector('meta[name="robots"]');
    let createdTag = null;
    let previousContent = null;

    if (existing) {
      previousContent = existing.getAttribute('content');
      existing.setAttribute('content', 'noindex, nofollow');
    } else {
      createdTag = document.createElement('meta');
      createdTag.setAttribute('name', 'robots');
      createdTag.setAttribute('content', 'noindex, nofollow');
      document.head.appendChild(createdTag);
    }

    return () => {
      if (createdTag && createdTag.parentNode) {
        createdTag.parentNode.removeChild(createdTag);
      } else if (existing) {
        if (previousContent === null) {
          existing.removeAttribute('content');
        } else {
          existing.setAttribute('content', previousContent);
        }
      }
    };
  }, []);

  return (
    <AdminAuthProvider>
      <Routes>
        <Route
          path="login"
          element={
            <Suspense fallback={<AdminPageFallback />}>
              <AdminLoginPage />
            </Suspense>
          }
        />

        <Route element={<AdminGuard />}>
          <Route element={<AdminLayout />}>
            <Route
              index
              element={
                <Suspense fallback={<AdminPageFallback />}>
                  <AdminDashboardPage />
                </Suspense>
              }
            />
            <Route
              path="contestants"
              element={
                <Suspense fallback={<AdminPageFallback />}>
                  <AdminContestantsPage />
                </Suspense>
              }
            />
            <Route
              path="voting"
              element={
                <Suspense fallback={<AdminPageFallback />}>
                  <AdminVotingPage />
                </Suspense>
              }
            />
            <Route
              path="results"
              element={
                <Suspense fallback={<AdminPageFallback />}>
                  <AdminResultsPage />
                </Suspense>
              }
            />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </AdminAuthProvider>
  );
}
