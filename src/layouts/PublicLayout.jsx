import { Outlet } from 'react-router-dom';
import Logo from '../components/Logo';
import {
  CAMPUS_NAME,
  DEPARTMENT_NAME,
  EVENT_NAME,
  UNIVERSITY_NAME,
} from '../lib/config';

export default function PublicLayout() {
  const currentYear = new Date().getFullYear();

  return (
    <div className="flex min-h-screen flex-col bg-cream text-ink-900">
      <header className="border-b border-gold-300/80 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
          <div className="shrink-0">
            <Logo size="sm" />
          </div>
          <p className="font-display text-sm font-bold tracking-tight text-royal-800 sm:text-base md:text-lg">
            {EVENT_NAME}
          </p>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-10 lg:px-8">
        <Outlet />
      </main>

      <footer className="border-t border-gold-200/80 bg-cream-50/80 px-4 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] text-center sm:px-6 lg:px-8">
        <p className="mx-auto max-w-2xl text-xs leading-relaxed text-ink-500 sm:text-sm">
          {UNIVERSITY_NAME}, {CAMPUS_NAME}, {DEPARTMENT_NAME} &middot; {currentYear}
        </p>
      </footer>
    </div>
  );
}
