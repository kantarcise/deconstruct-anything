import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="campaign-loading" style={{ flexDirection: 'column', gap: 14, padding: 24, textAlign: 'center' }}>
          <h1 style={{ fontFamily: 'var(--font-serif)', fontSize: '2rem', color: '#fbf8f1' }}>
            Something went off the map
          </h1>
          <p style={{ maxWidth: 420, color: 'rgba(235, 230, 220, 0.78)', lineHeight: 1.55 }}>
            BraveMap hit an unexpected rendering issue. Reloading will restore your saved progress.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="glass-pill"
            style={{ background: '#fbbf24', color: '#090d14', fontWeight: 700 }}
          >
            Reload BraveMap
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
