import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import Logo from '../components/Logo';
import { useAdminAuth } from '../context/AdminAuthContext';

const NAV_ITEMS = [
  {
    to: '/admin',
    label: 'Dashboard',
    end: true,
    icon: (
      <svg className="h-5 w-5 shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <path d="M2 4.75A2.75 2.75 0 014.75 2h3.5A2.75 2.75 0 0111 4.75v3.5A2.75 2.75 0 018.25 11h-3.5A2.75 2.75 0 012 8.25v-3.5zm0 8A2.75 2.75 0 014.75 10h3.5A2.75 2.75 0 0111 12.75v2.5A2.75 2.75 0 018.25 18h-3.5A2.75 2.75 0 012 15.25v-2.5zM13 4.75A2.75 2.75 0 0115.75 2h-.5A2.75 2.75 0 0118 4.75v10.5A2.75 2.75 0 0115.25 18h.5A2.75 2.75 0 0113 15.25V4.75z" />
      </svg>
    ),
  },
  {
    to: '/admin/contestants',
    label: 'Contestants',
    end: false,
    icon: (
      <svg className="h-5 w-5 shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <path d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z" />
      </svg>
    ),
  },
  {
    to: '/admin/voting',
    label: 'Voting',
    end: false,
    icon: (
      <svg className="h-5 w-5 shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <path
          fillRule="evenodd"
          d="M16.704 5.29a1 1 0 010 1.42l-7.2 7.2a1 1 0 01-1.42 0l-3.2-3.2a1 1 0 111.42-1.42l2.49 2.49 6.49-6.49a1 1 0 011.42 0z"
          clipRule="evenodd"
        />
      </svg>
    ),
  },
  {
    to: '/admin/results',
    label: 'Results',
    end: false,
    icon: (
      <svg className="h-5 w-5 shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
        <path d="M3 13.75a.75.75 0 01.75-.75h2.5a.75.75 0 01.75.75v3.5a.75.75 0 01-.75.75h-2.5a.75.75 0 01-.75-.75v-3.5zm5.5-5a.75.75 0 01.75-.75h2.5a.75.75 0 01.75.75v8.5a.75.75 0 01-.75.75h-2.5a.75.75 0 01-.75-.75v-8.5zm5.5-5a.75.75 0 01.75-.75h2.5a.75.75 0 01.75.75v13.5a.75.75 0 01-.75.75h-2.5a.75.75 0 01-.75-.75V3.75z" />
      </svg>
    ),
  },
];

const ROUTE_TITLES = {
  '/admin': 'Dashboard',
  '/admin/contestants': 'Contestants',
  '/admin/voting': 'Voting Controls',
  '/admin/results': 'Results',
};

function SidebarContent({ adminEmail, onNavigate, onSignOut, signingOut }) {
  return (
    <div className="flex h-full flex-col bg-royal-800 text-white">
      <div className="border-b border-royal-700 px-5 py-5">
        <div className="inline-flex rounded-xl bg-white px-2.5 py-1.5 shadow-xs">
          <Logo size="sm" />
        </div>
        <p className="mt-3 text-xs font-semibold tracking-wide text-gold-300 uppercase">
          Admin Portal
        </p>
      </div>

      <nav aria-label="Admin navigation" className="flex-1 space-y-1.5 px-3 py-4">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              `flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400 ${
                isActive
                  ? 'bg-gold-500 font-semibold text-royal-900 shadow-xs'
                  : 'font-medium text-royal-100 hover:bg-royal-700 hover:text-white'
              }`
            }
          >
            {item.icon}
            <span className="whitespace-nowrap">{item.label}</span>
          </NavLink>
        ))}
      </nav>

      <div className="border-t border-royal-700 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        {adminEmail && (
          <p
            title={adminEmail}
            className="mb-2 truncate px-3.5 text-xs font-medium text-royal-200"
          >
            {adminEmail}
          </p>
        )}
        <button
          type="button"
          onClick={onSignOut}
          disabled={signingOut}
          className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-royal-100 transition-colors duration-150 hover:bg-royal-700 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-400 disabled:opacity-60"
        >
          <svg className="h-5 w-5 shrink-0" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path
              fillRule="evenodd"
              d="M3 4.25A2.25 2.25 0 015.25 2h5.5A2.25 2.25 0 0113 4.25v2a.75.75 0 01-1.5 0v-2a.75.75 0 00-.75-.75h-5.5a.75.75 0 00-.75.75v11.5c0 .414.336.75.75.75h5.5a.75.75 0 00.75-.75v-2a.75.75 0 011.5 0v2A2.25 2.25 0 0110.75 18h-5.5A2.25 2.25 0 013 15.75V4.25z"
              clipRule="evenodd"
            />
            <path
              fillRule="evenodd"
              d="M19 10a.75.75 0 00-.75-.75H8.704l1.048-.943a.75.75 0 10-1.004-1.114l-2.5 2.25a.75.75 0 000 1.114l2.5 2.25a.75.75 0 101.004-1.114l-1.048-.943h9.546A.75.75 0 0019 10z"
              clipRule="evenodd"
            />
          </svg>
          <span className="whitespace-nowrap">
            {signingOut ? 'Signing out...' : 'Sign out'}
          </span>
        </button>
      </div>
    </div>
  );
}

export default function AdminLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const { pathname } = useLocation();
  const { user, signOut } = useAdminAuth();

  const pageTitle = ROUTE_TITLES[pathname] || 'Admin';
  const adminEmail = user?.email || '';

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setDrawerOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [drawerOpen]);

  const handleSignOut = async () => {
    setSigningOut(true);
    setDrawerOpen(false);
    await signOut();
  };

  return (
    <div className="min-h-screen bg-cream text-ink-900">
      {/* Mobile Top Bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-gold-500/40 bg-royal-800 px-4 py-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] text-white lg:hidden">
        <div className="flex items-center gap-3">
          <div className="inline-flex rounded-lg bg-white px-2 py-1">
            <Logo size="sm" className="!h-7" />
          </div>
          <span className="font-display text-base font-bold tracking-tight text-gold-200">
            Admin
          </span>
        </div>

        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          aria-label="Open navigation menu"
          aria-expanded={drawerOpen}
          aria-controls="admin-mobile-drawer"
          className="flex h-11 w-11 items-center justify-center rounded-xl text-white transition-colors hover:bg-royal-700 focus-visible:outline-2 focus-visible:outline-gold-400"
        >
          <svg className="h-6 w-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
      </header>

      {/* Mobile Slide-In Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
          <div
            className="fixed inset-0 bg-royal-900/60 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside
            id="admin-mobile-drawer"
            className="relative z-10 flex h-full w-72 max-w-[85vw] flex-col shadow-2xl"
          >
            <div className="absolute top-3 right-3 z-20">
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close navigation menu"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-royal-100 hover:bg-royal-700 hover:text-white focus-visible:outline-2 focus-visible:outline-gold-400"
              >
                <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                  <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
                </svg>
              </button>
            </div>
            <SidebarContent
              adminEmail={adminEmail}
              onNavigate={() => setDrawerOpen(false)}
              onSignOut={handleSignOut}
              signingOut={signingOut}
            />
          </aside>
        </div>
      )}

      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-20 lg:block lg:w-64 lg:border-r lg:border-royal-700">
        <SidebarContent
          adminEmail={adminEmail}
          onSignOut={handleSignOut}
          signingOut={signingOut}
        />
      </aside>

      {/* Main Content Area */}
      <div className="lg:pl-64">
        <div className="border-b border-gold-200/80 bg-white/80 px-4 py-4 sm:px-6 lg:px-8">
          <h1 className="font-display text-2xl font-bold text-royal-800 sm:text-3xl">
            {pageTitle}
          </h1>
        </div>
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
