import Logo from './Logo';
import Card from './ui/Card';

export default function ConfigMissingScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-cream px-4 py-12">
      <Card padding="lg" className="w-full max-w-md text-center">
        <div className="flex justify-center">
          <Logo size="md" />
        </div>
        <h1 className="mt-5 font-display text-2xl font-bold text-royal-800">
          Configuration missing
        </h1>
        <p className="mt-2.5 text-base text-ink-700">
          This application cannot connect to the voting service because the environment
          configuration is incomplete.
        </p>
        <p className="mt-3 rounded-xl border border-gold-200 bg-cream px-4 py-3 text-left text-sm text-ink-700">
          Please set <code className="font-semibold text-royal-800">VITE_SUPABASE_URL</code> and{' '}
          <code className="font-semibold text-royal-800">VITE_SUPABASE_ANON_KEY</code> in your{' '}
          <code className="font-semibold text-royal-800">.env</code> file and restart the app.
        </p>
      </Card>
    </div>
  );
}
