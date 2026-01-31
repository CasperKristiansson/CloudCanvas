import { describe, expect, it, vi, beforeEach } from "vitest";

import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { createApp, type Dependencies } from "../server";

vi.mock("../auth/jwt", () => ({
  authenticate: vi.fn(async () => null),
  requireAuth: vi.fn(async () => ({
    userId: "user-1",
    claims: {},
    token: "token",
  })),
}));

const buildEvent = (
  method: string,
  path: string,
  body?: string,
): APIGatewayProxyEventV2 => ({
  version: "2.0",
  routeKey: "$default",
  rawPath: path,
  rawQueryString: "",
  headers: {},
  requestContext: {
    accountId: "",
    apiId: "",
    domainName: "",
    domainPrefix: "",
    http: {
      method,
      path,
      protocol: "HTTP/1.1",
      sourceIp: "127.0.0.1",
      userAgent: "vitest",
    },
    requestId: "req-1",
    routeKey: "$default",
    stage: "$default",
    time: "",
    timeEpoch: 0,
  },
  isBase64Encoded: false,
  body,
});

const buildDeps = (): Dependencies => ({
  projectsRepo: {
    list: vi.fn(async () => []),
    create: vi.fn(async () => ({
      id: "project-1",
      name: "Demo",
      createdAt: "",
      updatedAt: "",
    })),
    update: vi.fn(),
    delete: vi.fn(),
    get: vi.fn(),
  } as unknown as Dependencies["projectsRepo"],
  foldersRepo: {
    list: vi.fn(async () => []),
    create: vi.fn(),
    update: vi.fn(),
    delete: vi.fn(),
    get: vi.fn(),
  } as unknown as Dependencies["foldersRepo"],
  drawingsRepo: {
    list: vi.fn(async () => []),
    create: vi.fn(),
    update: vi.fn(),
    get: vi.fn(),
    trash: vi.fn(),
    restore: vi.fn(),
    remove: vi.fn(),
    touchContent: vi.fn(),
  } as unknown as Dependencies["drawingsRepo"],
  assetsRepo: {
    create: vi.fn(),
    get: vi.fn(),
  } as unknown as Dependencies["assetsRepo"],
  sharesRepo: {
    create: vi.fn(),
    get: vi.fn(),
    delete: vi.fn(),
  } as unknown as Dependencies["sharesRepo"],
  tagsRepo: {} as unknown as Dependencies["tagsRepo"],
  trashRepo: {} as unknown as Dependencies["trashRepo"],
  s3Store: {
    putDrawingJson: vi.fn(),
    getDrawingJson: vi.fn(),
    deleteDrawingJson: vi.fn(),
    getAssetUploadUrl: vi.fn(),
    getAssetDownloadUrl: vi.fn(),
  } as unknown as Dependencies["s3Store"],
  trashRetentionDays: undefined,
});

describe("cloud-api handler", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("handles health", async () => {
    const app = createApp(buildDeps());
    const response = await app.handleRequest(buildEvent("GET", "/health"));
    expect(response.statusCode).toBe(200);
  });

  it("creates projects", async () => {
    const deps = buildDeps();
    const app = createApp(deps);
    const response = await app.handleRequest(
      buildEvent("POST", "/projects", JSON.stringify({ name: "Demo" })),
    );
    expect(response.statusCode).toBe(201);
    expect(deps.projectsRepo.create).toHaveBeenCalled();
  });
});
