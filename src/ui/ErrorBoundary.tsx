import { Component, type ReactNode } from 'react';
import { strings } from '../i18n';

interface State {
  failed: boolean;
}

/** Shows a calm message with a reload button instead of a blank page. Progress is safe in localStorage. */
export class ErrorBoundary extends Component<{ children: ReactNode; onHome: () => void; page: string }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  // Going home may happen later (history.back is async), so try again only once the page has changed.
  componentDidUpdate(prev: { page: string }) {
    if (this.state.failed && prev.page !== this.props.page) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const t = strings.error;
    return (
      <main className="panel" role="alert" data-testid="error">
        <h1 className="game-title">{t.heading}</h1>
        <p>{navigator.onLine ? t.body : t.offline}</p>
        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
            {t.reload}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => this.props.onHome()}
          >
            {t.home}
          </button>
        </div>
      </main>
    );
  }
}
