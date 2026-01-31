import type {
  APIGatewayProxyEventV2,
  APIGatewayProxyResultV2,
} from "aws-lambda";

import { ApiError, type ErrorEnvelope } from "./errors";

export type JsonResponse = APIGatewayProxyResultV2;

export const json = (
  statusCode: number,
  body: Record<string, unknown>,
  headers?: Record<string, string>,
): JsonResponse => ({
  statusCode,
  headers: {
    "content-type": "application/json",
    ...(headers ?? {}),
  },
  body: JSON.stringify(body),
});

export const ok = (
  data: Record<string, unknown>,
  requestId?: string,
): JsonResponse =>
  json(200, {
    ok: true,
    requestId,
    data,
  });

export const created = (
  data: Record<string, unknown>,
  requestId?: string,
): JsonResponse =>
  json(201, {
    ok: true,
    requestId,
    data,
  });

export const noContent = (): JsonResponse => ({
  statusCode: 204,
  headers: {
    "content-type": "application/json",
  },
});

export const errorResponse = (
  error: ApiError,
  requestId?: string,
): JsonResponse =>
  json(error.statusCode, {
    ok: false,
    requestId,
    error: {
      code: error.code,
      message: error.message,
      details: error.details,
    } satisfies ErrorEnvelope,
  });

export const parseJsonBody = (
  event: APIGatewayProxyEventV2,
): Record<string, unknown> | undefined => {
  if (!event.body) {
    return undefined;
  }
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, "base64").toString("utf8")
    : event.body;
  if (!raw) {
    return undefined;
  }
  return JSON.parse(raw) as Record<string, unknown>;
};

export const getHeader = (
  event: APIGatewayProxyEventV2,
  name: string,
): string | undefined => {
  const headerValue = event.headers?.[name] ?? event.headers?.[name.toLowerCase()];
  if (!headerValue) {
    return undefined;
  }
  if (Array.isArray(headerValue)) {
    return headerValue[0];
  }
  return headerValue;
};

export const normalizePath = (path: string): string => {
  if (!path) {
    return "/";
  }
  if (path === "/") {
    return "/";
  }
  const trimmed = path.endsWith("/") ? path.slice(0, -1) : path;
  return trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
};

export const stripBasePath = (path: string, basePath = "/api"): string => {
  if (path === basePath) {
    return "/";
  }
  if (path.startsWith(`${basePath}/`)) {
    return path.slice(basePath.length);
  }
  return path;
};
