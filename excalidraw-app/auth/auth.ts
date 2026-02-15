import {
  buildAuthorizeUrl,
  buildLogoutUrl,
  createCodeChallenge,
  createCodeVerifier,
  getClientId,
  getRedirectUri,
  getTokenUrl,
} from "./cognito";
import { clearTokens, loadTokens, saveTokens, type StoredTokens } from "./storage";

export type AuthUser = {
  id: string;
  name?: string;
  email?: string;
  avatarUrl?: string;
};

const SESSION_STATE_KEY = "cloudcanvas.auth.state";
const SESSION_VERIFIER_KEY = "cloudcanvas.auth.verifier";
const SESSION_RETURN_TO_KEY = "cloudcanvas.auth.return_to";

// In dev, React StrictMode intentionally mounts/unmounts components twice which
// can cause the auth callback handler to run concurrently and try to redeem the
// same authorization `code` twice (Cognito then returns `invalid_grant`).
let authCallbackInFlight: Promise<StoredTokens | null> | null = null;
let authCallbackCode: string | null = null;

const storeReturnTo = () => {
  // Keep it same-origin and path-only so we don't accidentally persist tokens or
  // bounce to another origin.
  const returnTo =
    window.location.pathname + window.location.search + window.location.hash;
  sessionStorage.setItem(SESSION_RETURN_TO_KEY, returnTo);
};

const consumeReturnTo = (): string => {
  const raw = sessionStorage.getItem(SESSION_RETURN_TO_KEY);
  sessionStorage.removeItem(SESSION_RETURN_TO_KEY);
  if (!raw) {
    return "/";
  }
  try {
    const url = new URL(raw, window.location.origin);
    if (url.origin !== window.location.origin) {
      return "/";
    }
    const path = `${url.pathname}${url.search}${url.hash}` || "/";
    return path.startsWith("/auth/callback") ? "/" : path;
  } catch {
    return "/";
  }
};

const base64UrlDecode = (value: string) => {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  return atob(padded);
};

const decodeJwtPayload = (token: string): Record<string, unknown> => {
  const segment = token.split(".")[1];
  if (!segment) {
    return {};
  }
  try {
    const json = base64UrlDecode(segment);
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return {};
  }
};

export const getUserFromTokens = (tokens: StoredTokens | null): AuthUser | null => {
  if (!tokens) {
    return null;
  }
  const payload = decodeJwtPayload(tokens.idToken || tokens.accessToken);
  const id = (payload.sub as string) || (payload["cognito:username"] as string);
  if (!id) {
    return null;
  }
  return {
    id,
    name: payload.name as string | undefined,
    email: payload.email as string | undefined,
    avatarUrl: payload.picture as string | undefined,
  };
};

const storePkceSession = (state: string, verifier: string) => {
  sessionStorage.setItem(SESSION_STATE_KEY, state);
  sessionStorage.setItem(SESSION_VERIFIER_KEY, verifier);
};

const clearPkceSession = () => {
  sessionStorage.removeItem(SESSION_STATE_KEY);
  sessionStorage.removeItem(SESSION_VERIFIER_KEY);
};

const readPkceSession = () => ({
  state: sessionStorage.getItem(SESSION_STATE_KEY) || "",
  verifier: sessionStorage.getItem(SESSION_VERIFIER_KEY) || "",
});

export const startLogin = async () => {
  const state = crypto.randomUUID();
  const verifier = createCodeVerifier();
  const challenge = await createCodeChallenge(verifier);
  storePkceSession(state, verifier);
  storeReturnTo();
  window.location.assign(buildAuthorizeUrl({ state, codeChallenge: challenge }));
};

export const logout = () => {
  clearTokens();
  clearPkceSession();
  sessionStorage.removeItem(SESSION_RETURN_TO_KEY);
  window.location.assign(buildLogoutUrl());
};

export const isAuthCallback = () => {
  const params = new URLSearchParams(window.location.search);
  return params.has("code");
};

const exchangeCodeForTokens = async (code: string, verifier: string) => {
  const params = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: getClientId(),
    redirect_uri: getRedirectUri(),
    code,
    code_verifier: verifier,
  });

  const response = await fetch(getTokenUrl(), {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || "Token exchange failed");
  }

  return (await response.json()) as {
    access_token: string;
    id_token?: string;
    refresh_token?: string;
    expires_in: number;
    token_type?: string;
    scope?: string;
  };
};

const refreshTokens = async (refreshToken: string) => {
  const params = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: getClientId(),
    refresh_token: refreshToken,
  });

  const response = await fetch(getTokenUrl(), {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(message || "Token refresh failed");
  }

  return (await response.json()) as {
    access_token: string;
    id_token?: string;
    expires_in: number;
    token_type?: string;
    scope?: string;
  };
};

const saveTokenResponse = (response: {
  access_token: string;
  id_token?: string;
  refresh_token?: string;
  expires_in: number;
  token_type?: string;
  scope?: string;
}) => {
  const expiresAt = Date.now() + response.expires_in * 1000;
  saveTokens({
    accessToken: response.access_token,
    idToken: response.id_token,
    refreshToken: response.refresh_token,
    expiresAt,
    tokenType: response.token_type,
    scope: response.scope,
  });
};

export const handleAuthCallback = async () => {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  const state = params.get("state") || "";
  if (!code) {
    return null;
  }

  // If we are already redeeming the same code, return the same promise to
  // avoid a second exchange that will fail with `invalid_grant`.
  if (authCallbackInFlight && authCallbackCode === code) {
    return authCallbackInFlight;
  }

  authCallbackCode = code;
  authCallbackInFlight = (async () => {
    const session = readPkceSession();
    if (session.state && state && session.state !== state) {
      throw new Error("Auth state mismatch");
    }
    const verifier = session.verifier;
    if (!verifier) {
      throw new Error("Missing PKCE verifier");
    }

    const tokenResponse = await exchangeCodeForTokens(code, verifier);
    saveTokenResponse(tokenResponse);
    clearPkceSession();

    const returnTo = consumeReturnTo();
    window.history.replaceState({}, document.title, returnTo);
    return loadTokens();
  })();

  try {
    return await authCallbackInFlight;
  } finally {
    authCallbackInFlight = null;
    authCallbackCode = null;
  }
};

export const getValidTokens = async (): Promise<StoredTokens | null> => {
  const tokens = loadTokens();
  if (!tokens) {
    return null;
  }
  const skewMs = 60_000;
  if (tokens.expiresAt - skewMs > Date.now()) {
    return tokens;
  }
  if (!tokens.refreshToken) {
    clearTokens();
    return null;
  }

  const refreshed = await refreshTokens(tokens.refreshToken);
  saveTokens({
    accessToken: refreshed.access_token,
    idToken: refreshed.id_token ?? tokens.idToken,
    refreshToken: tokens.refreshToken,
    expiresAt: Date.now() + refreshed.expires_in * 1000,
    tokenType: refreshed.token_type,
    scope: refreshed.scope,
  });
  return loadTokens();
};
