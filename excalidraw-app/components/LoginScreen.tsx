import React from "react";

import "./LoginScreen.scss";

type LoginScreenProps = {
  onLogin: () => void;
  isLoading: boolean;
  error?: string;
};

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onLogin,
  isLoading,
  error,
}) => {
  return (
    <div className="cloudcanvas-login">
      <div className="cloudcanvas-login__backdrop" aria-hidden="true">
        <div className="cloudcanvas-login__grid" />
        <div className="cloudcanvas-login__orb cloudcanvas-login__orb--one" />
        <div className="cloudcanvas-login__orb cloudcanvas-login__orb--two" />
        <div className="cloudcanvas-login__orb cloudcanvas-login__orb--three" />
      </div>
      <div className="cloudcanvas-login__content">
        <div className="cloudcanvas-login__hero">
          <span className="cloudcanvas-login__eyebrow">CloudCanvas</span>
          <h1>Sketch bold ideas. Store them once.</h1>
          <p>
            A Google-only workspace for Excalidraw-style thinking, backed by
            AWS. Projects, folders, drawings - all synced automatically.
          </p>
          <div className="cloudcanvas-login__meta">
            <div>
              <span>Eu-north-1</span>
              <strong>AWS-native storage</strong>
            </div>
            <div>
              <span>Realtime ready</span>
              <strong>Share links built in</strong>
            </div>
          </div>
        </div>

        <div className="cloudcanvas-login__card">
          <div className="cloudcanvas-login__card-header">
            <span className="cloudcanvas-login__label">Sign in</span>
            <h2>Continue with Google</h2>
            <p>Use your Google account to enter your CloudCanvas workspace.</p>
          </div>
          <button
            className="cloudcanvas-login__button"
            onClick={onLogin}
            disabled={isLoading}
          >
            <span className="cloudcanvas-login__button-icon">
              <span className="cloudcanvas-login__g">G</span>
            </span>
            {isLoading ? "Signing you in..." : "Continue with Google"}
          </button>
          {error && <div className="cloudcanvas-login__error">{error}</div>}
          <div className="cloudcanvas-login__hint">
            Your drawings stay private until you share a link.
          </div>
        </div>
      </div>
    </div>
  );
};
