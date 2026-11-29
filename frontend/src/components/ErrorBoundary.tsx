import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import i18n from '../lib/i18n';
import { Button } from './ui/Button';

interface Props {
  children: ReactNode;
}
interface State {
  hasError: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <main className="page flex min-h-[70vh] flex-col items-center justify-center text-center">
        <p className="text-sm font-semibold text-invalid">EMS</p>
        <h1 className="mt-2 text-3xl font-bold">{i18n.t('errors.boundaryTitle')}</h1>
        <p className="mt-2 max-w-md text-sm muted">{i18n.t('errors.boundaryText')}</p>
        <div className="mt-6 flex gap-2">
          <Button onClick={() => window.location.reload()}>{i18n.t('errors.reload')}</Button>
          <Button variant="secondary" onClick={() => (window.location.href = '/')}>
            {i18n.t('errors.goHome')}
          </Button>
        </div>
      </main>
    );
  }
}
