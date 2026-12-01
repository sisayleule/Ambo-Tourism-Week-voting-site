import { Component } from 'react';
import Button from './Button';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  handleRefresh = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-cream px-4 py-12">
          <div className="w-full max-w-md rounded-2xl border border-gold-200 bg-white p-6 text-center shadow-[var(--shadow-card)] sm:p-8">
            <h1 className="font-display text-2xl font-bold text-royal-800">
              Something went wrong
            </h1>
            <p className="mt-2 text-base text-ink-500">
              Something went wrong, please refresh the page to continue.
            </p>
            <div className="mt-6">
              <Button variant="primary" fullWidth onClick={this.handleRefresh}>
                Refresh page
              </Button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
