import { Link, Navigate, Outlet } from 'react-router-dom';
import { useAdminAuth } from '../../context/AdminAuthContext';
import Logo from '../Logo';
import Button from '../ui/Button';
import Card from '../ui/Card';
import Spinner from '../ui/Spinner';

export default function AdminGuard() {
  const { session, isAdmin, loading, error, signOut, retryAdminCheck } = useAdminAuth();

  if (loading || (session && isAdmin === null && !error)) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-cream px-4">
        <Logo size="md" />
        <Spinner size="lg" className="text-royal-500" label="Checking admin access" />
        <p className="text-sm font-medium text-ink-500">Verifying admin access...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream px-4 py-12">
        <Card padding="lg" className="w-full max-w-md text-center">
          <div className="flex justify-center">
            <Logo size="md" />
          </div>
          <h1 className="mt-5 font-display text-2xl font-bold text-royal-800">
            Verification Error
          </h1>
          <p className="mt-2 text-base text-ink-700">{error}</p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <Button variant="primary" onClick={retryAdminCheck}>
              Retry
            </Button>
            <Button variant="outline" onClick={signOut}>
              Sign out
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/admin/login" replace />;
  }

  if (isAdmin === false) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-cream px-4 py-12">
        <Card padding="lg" className="w-full max-w-md text-center">
          <div className="flex justify-center">
            <Logo size="md" />
          </div>
          <h1 className="mt-5 font-display text-2xl font-bold text-royal-800">
            Access denied
          </h1>
          <p className="mt-2 text-base text-ink-700">
            This account does not have admin access.
          </p>
          <div className="mt-6 flex flex-col gap-2.5">
            <Button variant="primary" fullWidth onClick={signOut}>
              Sign out
            </Button>
            <Link to="/" className="block">
              <Button variant="outline" fullWidth>
                Back to Public Voting
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return <Outlet />;
}
