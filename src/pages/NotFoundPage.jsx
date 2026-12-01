import { Link } from 'react-router-dom';
import Logo from '../components/Logo';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-cream px-4 py-12">
      <Card padding="lg" className="w-full max-w-md text-center">
        <div className="flex justify-center">
          <Logo size="md" />
        </div>
        <p className="mt-5 text-xs font-semibold tracking-wider text-gold-700 uppercase">
          404
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold text-royal-800 sm:text-3xl">
          Page Not Found
        </h1>
        <p className="mt-2 text-base text-ink-500">
          The page you are looking for does not exist or may have been moved.
        </p>
        <div className="mt-6">
          <Link to="/" className="block">
            <Button variant="primary" fullWidth>
              Back to Voting Home
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
