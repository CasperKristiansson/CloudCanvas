type CognitoConfig = {
  baseUrl: string;
  clientId: string;
  redirectUri: string;
  logoutUri: string;
  scopes: string;
};

const normalizeBaseUrl = (domain: string) =>
  domain.startsWith("http") ? domain : `https://${domain}`;

export const getCognitoConfig = (): CognitoConfig => {
  const domain = import.meta.env.VITE_COGNITO_DOMAIN;
  const clientId = import.meta.env.VITE_COGNITO_CLIENT_ID;
  const redirectUri = import.meta.env.VITE_COGNITO_REDIRECT_URI;
  const logoutUri =
    import.meta.env.VITE_COGNITO_LOGOUT_URI || redirectUri || window.location.origin;
  const scopes = import.meta.env.VITE_COGNITO_SCOPES || "openid email profile";

  if (!domain || !clientId || !redirectUri) {
    throw new Error("Missing Cognito configuration");
  }

  return {
    baseUrl: normalizeBaseUrl(domain),
    clientId,
    redirectUri,
    logoutUri,
    scopes,
  };
};

const toBase64Url = (buffer: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

export const createCodeVerifier = () => {
  const randomBytes = new Uint8Array(32);
  window.crypto.getRandomValues(randomBytes);
  return toBase64Url(randomBytes.buffer);
};

export const createCodeChallenge = async (verifier: string) => {
  const data = new TextEncoder().encode(verifier);
  const digest = await window.crypto.subtle.digest("SHA-256", data);
  return toBase64Url(digest);
};

export const buildAuthorizeUrl = (input: {
  state: string;
  codeChallenge: string;
}) => {
  const config = getCognitoConfig();
  const params = new URLSearchParams({
    response_type: "code",
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    scope: config.scopes,
    state: input.state,
    code_challenge: input.codeChallenge,
    code_challenge_method: "S256",
  });
  return `${config.baseUrl}/oauth2/authorize?${params.toString()}`;
};

export const buildLogoutUrl = () => {
  const config = getCognitoConfig();
  const params = new URLSearchParams({
    client_id: config.clientId,
    logout_uri: config.logoutUri,
  });
  return `${config.baseUrl}/logout?${params.toString()}`;
};

export const getTokenUrl = () => {
  const config = getCognitoConfig();
  return `${config.baseUrl}/oauth2/token`;
};

export const getClientId = () => getCognitoConfig().clientId;
export const getRedirectUri = () => getCognitoConfig().redirectUri;
