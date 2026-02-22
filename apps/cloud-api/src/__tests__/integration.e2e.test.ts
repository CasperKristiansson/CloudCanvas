import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import {
  CreateTableCommand,
  DeleteTableCommand,
  DynamoDBClient,
  waitUntilTableExists,
} from "@aws-sdk/client-dynamodb";
import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
  S3Client,
  type BucketLocationConstraint,
} from "@aws-sdk/client-s3";

import type { CloudApiConfig } from "../config";
import { createApp, type Dependencies } from "../server";
import { ProjectsRepo } from "../repos/projects";
import { DrawingsRepo } from "../repos/drawings";
import { AssetsRepo } from "../repos/assets";
import { SharesRepo } from "../repos/shares";
import { TagsRepo } from "../repos/tags";
import { TrashRepo } from "../repos/trash";
import { S3Store } from "../services/s3";

vi.mock("../auth/jwt", () => ({
  authenticate: vi.fn(async () => null),
  requireAuth: vi.fn(async () => ({
    userId: "user-1",
    claims: {},
    token: "token",
  })),
}));

const localstackEndpoint =
  process.env.LOCALSTACK_ENDPOINT || process.env.AWS_ENDPOINT_URL;

const run = localstackEndpoint ? describe : describe.skip;

const ensureAwsEnv = () => {
  process.env.AWS_ACCESS_KEY_ID ||= "test";
  process.env.AWS_SECRET_ACCESS_KEY ||= "test";
  process.env.AWS_REGION ||= "eu-north-1";
};

const buildEvent = (
  method: string,
  path: string,
  body?: string,
  query?: Record<string, string>,
) => ({
  version: "2.0",
  routeKey: "$default",
  rawPath: path,
  rawQueryString: query ? new URLSearchParams(query).toString() : "",
  headers: {},
  queryStringParameters: query,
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

run("cloud-api integration (localstack)", () => {
  const region = process.env.AWS_REGION || "eu-north-1";
  const suffix = Math.random().toString(36).slice(2, 10);
  const tableName = `cloudcanvas_cloud_test_${suffix}`;
  const drawingsBucket = `cloudcanvas-drawings-${suffix}`;
  const assetsBucket = `cloudcanvas-assets-${suffix}`;

  let app: ReturnType<typeof createApp>;
  let s3Client: S3Client;
  let dynamoClient: DynamoDBClient;

  const config: CloudApiConfig = {
    tableName,
    drawingsBucket,
    assetsBucket,
    region,
    dynamoEndpoint: localstackEndpoint,
    s3Endpoint: localstackEndpoint,
    s3ForcePathStyle: true,
  };

  const buildDeps = (): Dependencies => ({
    projectsRepo: new ProjectsRepo(config),
    drawingsRepo: new DrawingsRepo(config),
    assetsRepo: new AssetsRepo(config),
    sharesRepo: new SharesRepo(config),
    tagsRepo: new TagsRepo(config),
    trashRepo: new TrashRepo(config),
    s3Store: new S3Store(config),
    trashRetentionDays: undefined,
  });

  const createTable = async () => {
    await dynamoClient.send(
      new CreateTableCommand({
        TableName: tableName,
        BillingMode: "PAY_PER_REQUEST",
        AttributeDefinitions: [
          { AttributeName: "pk", AttributeType: "S" },
          { AttributeName: "sk", AttributeType: "S" },
          { AttributeName: "gsi1pk", AttributeType: "S" },
          { AttributeName: "gsi1sk", AttributeType: "S" },
          { AttributeName: "gsi2pk", AttributeType: "S" },
          { AttributeName: "gsi2sk", AttributeType: "S" },
          { AttributeName: "gsi3pk", AttributeType: "S" },
          { AttributeName: "gsi3sk", AttributeType: "S" },
        ],
        KeySchema: [
          { AttributeName: "pk", KeyType: "HASH" },
          { AttributeName: "sk", KeyType: "RANGE" },
        ],
        GlobalSecondaryIndexes: [
          {
            IndexName: "gsi1",
            KeySchema: [
              { AttributeName: "gsi1pk", KeyType: "HASH" },
              { AttributeName: "gsi1sk", KeyType: "RANGE" },
            ],
            Projection: { ProjectionType: "ALL" },
          },
          {
            IndexName: "gsi2",
            KeySchema: [
              { AttributeName: "gsi2pk", KeyType: "HASH" },
              { AttributeName: "gsi2sk", KeyType: "RANGE" },
            ],
            Projection: { ProjectionType: "ALL" },
          },
          {
            IndexName: "gsi3",
            KeySchema: [
              { AttributeName: "gsi3pk", KeyType: "HASH" },
              { AttributeName: "gsi3sk", KeyType: "RANGE" },
            ],
            Projection: { ProjectionType: "ALL" },
          },
        ],
      }),
    );
    await waitUntilTableExists(
      { client: dynamoClient, maxWaitTime: 30 },
      { TableName: tableName },
    );
  };

  const createBucket = async (bucket: string) => {
    const createParams =
      region === "us-east-1"
        ? { Bucket: bucket }
        : {
            Bucket: bucket,
            CreateBucketConfiguration: {
              LocationConstraint: region as BucketLocationConstraint,
            },
          };
    await s3Client.send(new CreateBucketCommand(createParams));
  };

  const emptyBucket = async (bucket: string) => {
    const listed = await s3Client.send(
      new ListObjectsV2Command({ Bucket: bucket }),
    );
    if (!listed.Contents || listed.Contents.length === 0) {
      return;
    }
    await s3Client.send(
      new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: {
          Objects: listed.Contents.map((item) => ({ Key: item.Key! })),
        },
      }),
    );
  };

  const requestJson = async (
    method: string,
    path: string,
    body?: Record<string, unknown>,
    query?: Record<string, string>,
  ) => {
    const event = buildEvent(
      method,
      path,
      body ? JSON.stringify(body) : undefined,
      query,
    );
    const response = await app.handleRequest(event);
    if (typeof response === "string") {
      throw new Error("Expected structured response");
    }
    const payload = response.body ? JSON.parse(response.body) : {};
    return { response, payload, data: payload.data };
  };

  beforeAll(async () => {
    ensureAwsEnv();
    const credentials = {
      accessKeyId: process.env.AWS_ACCESS_KEY_ID || "test",
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || "test",
    };
    dynamoClient = new DynamoDBClient({
      region,
      endpoint: localstackEndpoint,
      credentials,
    });
    s3Client = new S3Client({
      region,
      endpoint: localstackEndpoint,
      forcePathStyle: true,
      credentials,
    });

    await createTable();
    await createBucket(drawingsBucket);
    await createBucket(assetsBucket);

    app = createApp(buildDeps());
  });

  afterAll(async () => {
    await emptyBucket(drawingsBucket);
    await emptyBucket(assetsBucket);
    await s3Client.send(new DeleteBucketCommand({ Bucket: drawingsBucket }));
    await s3Client.send(new DeleteBucketCommand({ Bucket: assetsBucket }));
    await dynamoClient.send(new DeleteTableCommand({ TableName: tableName }));
  });

  it("supports projects, drawings, assets, trash, and shares", async () => {
    const projectResponse = await requestJson("POST", "/projects", {
      name: "Demo",
    });
    expect(projectResponse.response.statusCode).toBe(201);
    const project = projectResponse.data.project;

    const listProjects = await requestJson("GET", "/projects");
    expect(listProjects.data.projects).toEqual([project]);

    const drawingResponse = await requestJson("POST", "/drawings", {
      title: "Draft",
      projectId: project.id,
      tags: ["alpha"],
    });
    expect(drawingResponse.response.statusCode).toBe(201);
    const drawing = drawingResponse.data.drawing;
    expect(drawing.isFavorite).toBe(false);
    expect(drawing.lastOpenedAt).toBeNull();

    const openedAt = new Date().toISOString();
    const updateDrawing = await requestJson("PATCH", `/drawings/${drawing.id}`, {
      isFavorite: true,
      lastOpenedAt: openedAt,
    });
    expect(updateDrawing.data.drawing.isFavorite).toBe(true);
    expect(updateDrawing.data.drawing.lastOpenedAt).toBe(openedAt);

    const listDrawings = await requestJson("GET", "/drawings", undefined, {
      projectId: project.id,
    });
    expect(listDrawings.data.drawings[0].id).toBe(drawing.id);

    const content = { type: "excalidraw", elements: [], appState: {} };
    const putContent = await requestJson(
      "PUT",
      `/drawings/${drawing.id}/content`,
      { content, version: 1 },
    );
    expect(putContent.response.statusCode).toBe(200);

    const getContent = await requestJson(
      "GET",
      `/drawings/${drawing.id}/content`,
    );
    expect(getContent.data.content).toEqual(content);

    const assetResponse = await requestJson("POST", "/assets", {
      drawingId: drawing.id,
      contentType: "image/png",
      size: 1024,
    });
    expect(assetResponse.response.statusCode).toBe(201);
    expect(assetResponse.data.uploadUrl).toContain(assetsBucket);
    const asset = assetResponse.data.asset;

    const getAsset = await requestJson("GET", `/assets/${asset.id}`);
    expect(getAsset.data.asset.id).toBe(asset.id);
    expect(getAsset.data.downloadUrl).toContain(assetsBucket);

    const shareResponse = await requestJson("POST", "/share", {
      targetType: "drawing",
      targetId: drawing.id,
    });
    expect(shareResponse.response.statusCode).toBe(201);
    const share = shareResponse.data.share;

    const shareList = await requestJson("GET", "/share", undefined, {
      targetType: "drawing",
      targetId: drawing.id,
    });
    expect(shareList.data.shares).toHaveLength(1);
    expect(shareList.data.shares[0].id).toBe(share.id);

    const expiresAt = new Date(Date.now() + 3600_000).toISOString();
    const updateShare = await requestJson("PATCH", `/share/${share.id}`, {
      expiresAt,
    });
    expect(updateShare.data.share.expiresAt).toBe(expiresAt);

    const clearShareExpiry = await requestJson("PATCH", `/share/${share.id}`, {
      expiresAt: null,
    });
    expect(clearShareExpiry.data.share.expiresAt).toBeNull();

    const shareView = await requestJson("GET", `/share/${share.id}`);
    expect(shareView.data.share.id).toBe(share.id);
    expect(shareView.data.drawing.id).toBe(drawing.id);
    expect(shareView.data.content).toEqual(content);

    const trashResponse = await requestJson(
      "DELETE",
      `/drawings/${drawing.id}`,
    );
    expect(trashResponse.data.drawing.trashedAt).toBeTruthy();

    const trashList = await requestJson("GET", "/trash");
    expect(trashList.data.drawings).toHaveLength(1);

    const restoreResponse = await requestJson(
      "POST",
      `/trash/${drawing.id}/restore`,
    );
    expect(restoreResponse.data.drawing.trashedAt).toBeNull();

    const afterRestore = await requestJson(
      "GET",
      `/drawings/${drawing.id}`,
    );
    expect(afterRestore.data.drawing.trashedAt).toBeNull();
  });
});
