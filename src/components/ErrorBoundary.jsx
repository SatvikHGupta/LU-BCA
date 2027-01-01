import { Component } from 'react';

// catches failed lazy chunks (usually a redeploy) and render crashes
export default class ErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(prev) {
    if (this.state.failed && prev.resetKey !== this.props.resetKey) this.setState({ failed: false });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="empty-state">
        <div>This page did not load. The site may have been updated.</div>
        <button className="download-btn" onClick={() => window.location.reload()}>Reload</button>
      </div>
    );
  }
}
