import { Component, type ReactNode } from 'react';
import { strings } from '../i18n';

interface State {
  failed: boolean;
}

/** Shows a calm message with a reload button instead of a blank page. Progress is safe in localStorage. */
export class ErrorBoundary extends Component<{ children: ReactNode; onHome: () => void }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const t = strings.error;
    return (
      <main className="panel" role="alert" data-testid="error">
        <h1 className="game-title">{t.heading}</h1>
        <p>{t.body}</p>
        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={() => location.reload()}>
            {t.reload}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              this.setState({ failed: false });
              this.props.onHome();
            }}
          >
            {t.home}
          </button>
        </div>
      </main>
    );
  }
}
