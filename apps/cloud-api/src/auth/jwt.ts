import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";

import { unauthorized } from "../errors";
import { getHeader } from "../http";

export type AuthResult = {
  userId: string;
  claims: JWTPayload;
  token: string;
};

const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

const getIssuerFromToken = (token: string): string | undefined => {
  const parts = token.split(".");
  if (parts.length < 2) {
    return undefined;
  }
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
    const payload = JSON.parse(
      Buffer.from(padded, "base64").toString("utf8"),
    ) as JWTPayload;
    if (typeof payload.iss === "string") {
      return payload.iss;
    }
    return undefined;
  } catch {
    return undefined;
  }
};

const getAuthConfig = () => ({
  region:
    process.env.AWS_REGION ||
    process.env.AWS_DEFAULT_REGION ||
    "eu-north-1",
  cognitoUserPoolId: process.env.COGNITO_USER_POOL_ID,
  cognitoClientId: process.env.COGNITO_CLIENT_ID,
});

const getIssuer = (token: string): string => {
  const config = getAuthConfig();
  if (config.cognitoUserPoolId) {
    return `https://cognito-idp.${config.region}.amazonaws.com/${config.cognitoUserPoolId}`;
  }
  const fromToken = getIssuerFromToken(token);
  if (!fromToken) {
    throw unauthorized("Missing Cognito issuer configuration");
  }
  return fromToken;
};

const getJwks = (issuer: string) => {
  const cached = jwksCache.get(issuer);
  if (cached) {
    return cached;
  }
  const jwks = createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`), {
    cooldownDuration: 5 * 60 * 1000,
    timeoutDuration: 5 * 1000,
  });
  jwksCache.set(issuer, jwks);
  return jwks;
};

export const extractBearerToken = (
  event: APIGatewayProxyEventV2,
): string | undefined => {
  const header = getHeader(event, "authorization");
  if (!header) {
    return undefined;
  }
  const match = header.match(/^Bearer\s+(.*)$/i);
  return match ? match[1] : undefined;
};

export const verifyJwt = async (token: string): Promise<AuthResult> => {
  const config = getAuthConfig();
  const issuer = getIssuer(token);
  const jwks = getJwks(issuer);
  const options = config.cognitoClientId
    ? { issuer, audience: config.cognitoClientId }
    : { issuer };
  const { payload } = await jwtVerify(token, jwks, options);
  const userId =
    (payload.sub as string | undefined) ||
    (payload["cognito:username"] as string | undefined) ||
    (payload.username as string | undefined);
  if (!userId) {
    throw unauthorized("Token missing user identity");
  }
  return {
    userId,
    claims: payload,
    token,
  };
};

export const authenticate = async (
  event: APIGatewayProxyEventV2,
): Promise<AuthResult | null> => {
  const token = extractBearerToken(event);
  if (!token) {
    return null;
  }
  return verifyJwt(token);
};

export const requireAuth = async (
  event: APIGatewayProxyEventV2,
): Promise<AuthResult> => {
  const auth = await authenticate(event);
  if (!auth) {
    throw unauthorized();
  }
  return auth;
};
