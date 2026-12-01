import { useId, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import Logo from '../../components/Logo';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Spinner from '../../components/ui/Spinner';
import { useAdminAuth } from '../../context/AdminAuthContext';
import { EVENT_NAME } from '../../lib/config';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const { session, isAdmin, loading: authLoading, signInWithPassword } = useAdminAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({ email: '', password: '' });
  const [formError, setFormError] = useState('');

  const emailErrorId = useId();
  const passwordErrorId = useId();

  if (!authLoading && session && isAdmin === true) {
    return <Navigate to="/admin" replace />;
  }

  const validate = () => {
    const nextErrors = { email: '', password: '' };
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      nextErrors.email = 'Email address is required.';
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      nextErrors.email = 'Please enter a valid email address.';
    }

    if (!password) {
      nextErrors.password = 'Password is required.';
    }

    setFieldErrors(nextErrors);
    return !nextErrors.email && !nextErrors.password;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submitting) return;

    setFormError('');
    if (!validate()) return;

    setSubmitting(true);
    const result = await signInWithPassword(email, password);
    setSubmitting(false);

    if (result.ok) {
      navigate('/admin', { replace: true });
    } else {
      setFormError(result.error || 'Invalid email or password.');
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-cream px-4 py-12">
      <Card padding="lg" className="w-full max-w-md">
        <div className="text-center">
          <div className="flex justify-center">
            <Logo size="md" />
          </div>
          <p className="mt-4 text-xs font-semibold tracking-wider text-gold-700 uppercase">
            {EVENT_NAME}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-royal-800 sm:text-3xl">
            Admin Sign In
          </h1>
          <p className="mt-1.5 text-sm text-ink-500">
            Authorized event coordinators only
          </p>
        </div>

        {authLoading ? (
          <div className="mt-8 flex flex-col items-center gap-3 py-6">
            <Spinner size="md" className="text-royal-500" label="Checking session" />
            <p className="text-sm text-ink-500">Checking session...</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-4">
            {formError && (
              <div
                role="alert"
                className="rounded-xl border border-error-200 bg-error-50 px-3.5 py-2.5 text-sm font-medium text-error-700"
              >
                {formError}
              </div>
            )}

            <div>
              <label
                htmlFor="admin-email"
                className="mb-1.5 block text-sm font-medium text-ink-900"
              >
                Email address
              </label>
              <input
                id="admin-email"
                name="email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) {
                    setFieldErrors((prev) => ({ ...prev, email: '' }));
                  }
                }}
                aria-invalid={Boolean(fieldErrors.email)}
                aria-describedby={fieldErrors.email ? emailErrorId : undefined}
                placeholder="admin@ambou.edu.et"
                className={`min-h-[44px] w-full rounded-xl border bg-white px-3.5 py-2.5 text-base text-ink-900 placeholder:text-ink-400 transition-colors focus:outline-2 focus:outline-offset-0 ${
                  fieldErrors.email
                    ? 'border-error-600 focus:border-error-600 focus:outline-error-600/20'
                    : 'border-ink-200 focus:border-royal-500 focus:outline-royal-500/20'
                }`}
              />
              {fieldErrors.email && (
                <p id={emailErrorId} className="mt-1.5 text-xs font-medium text-error-700">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="mb-1.5 block text-sm font-medium text-ink-900"
              >
                Password
              </label>
              <div className="relative">
                <input
                  id="admin-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) {
                      setFieldErrors((prev) => ({ ...prev, password: '' }));
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? passwordErrorId : undefined}
                  placeholder="Enter your password"
                  className={`min-h-[44px] w-full rounded-xl border bg-white py-2.5 pr-12 pl-3.5 text-base text-ink-900 placeholder:text-ink-400 transition-colors focus:outline-2 focus:outline-offset-0 ${
                    fieldErrors.password
                      ? 'border-error-600 focus:border-error-600 focus:outline-error-600/20'
                      : 'border-ink-200 focus:border-royal-500 focus:outline-royal-500/20'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute top-1/2 right-1 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-ink-500 transition-colors hover:bg-cream-200/70 hover:text-royal-800 focus-visible:outline-2 focus-visible:outline-royal-500"
                >
                  {showPassword ? (
                    <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                      <path
                        fillRule="evenodd"
                        d="M3.28 2.22a.75.75 0 00-1.06 1.06l14.5 14.5a.75.75 0 101.06-1.06l-1.745-1.745a10.029 10.029 0 003.3-4.38 1.651 1.651 0 000-1.185A10.004 10.004 0 009.999 3a9.956 9.956 0 00-4.744 1.194L3.28 2.22zM7.752 6.69l1.092 1.092a2.5 2.5 0 013.374 3.373l1.091 1.092a4 4 0 00-5.557-5.557z"
                        clipRule="evenodd"
                      />
                      <path d="M10.748 13.93l2.523 2.523a9.987 9.987 0 01-3.27.547c-4.258 0-7.894-2.66-9.337-6.41a1.651 1.651 0 010-1.186A10.007 10.007 0 012.839 6.02L6.07 9.252a4 4 0 004.678 4.678z" />
                    </svg>
                  ) : (
                    <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                      <path d="M10 12.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z" />
                      <path
                        fillRule="evenodd"
                        d="M.664 10.59a1.651 1.651 0 010-1.186A10.004 10.004 0 0110 3c4.257 0 7.893 2.66 9.336 6.41.147.381.146.804 0 1.186A10.004 10.004 0 0110 17c-4.257 0-7.893-2.66-9.336-6.41zM14 10a4 4 0 11-8 0 4 4 0 018 0z"
                        clipRule="evenodd"
                      />
                    </svg>
                  )}
                </button>
              </div>
              {fieldErrors.password && (
                <p id={passwordErrorId} className="mt-1.5 text-xs font-medium text-error-700">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                size="md"
                fullWidth
                loading={submitting}
              >
                Sign in
              </Button>
            </div>
          </form>
        )}
      </Card>
    </div>
  );
}
