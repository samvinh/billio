// The screen shown when rendering throws, in place of a blank page. It uses
// plain elements only, as a library may be what broke.
import React, { Component, createRef } from "react";
import { startNewBill } from "../Calculator/billStore";
import "./ErrorBoundary.css";

// Kept for the tab, so it outlasts a reload
const KEY = "crashed";

const crashedBefore = () => {
  try {
    return window.sessionStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
};

const markCrashed = (crashed) => {
  try {
    if (crashed) window.sessionStorage.setItem(KEY, "true");
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // only the second button depends on it
  }
};

const reload = () => window.location.reload();

const startOver = () => {
  if (!startNewBill()) return;
  markCrashed(false);
  reload();
};

class ErrorBoundary extends Component {
  state = { failed: false };
  // Read before this load can crash
  again = crashedBefore();
  heading = createRef();

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch() {
    markCrashed(true);
    this.heading.current?.focus();
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="crash">
        <h1 ref={this.heading} tabIndex={-1}>
          Something went wrong
        </h1>
        <p>Your saved bills are still on this device.</p>
        <button type="button" className="crash-reload" onClick={reload}>
          Reload
        </button>
        {/* Reloading didn't help, so the open bill may be the cause */}
        {this.again && (
          <button type="button" onClick={startOver}>
            Start a new bill
          </button>
        )}
      </main>
    );
  }
}

export default ErrorBoundary;
