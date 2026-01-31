import type { CloudApiConfig } from "../config";
import { notFound } from "../errors";
import { nowIso } from "../utils/time";
import { newId } from "../utils/ids";
import {
  createDynamoClient,
  getItem,
  putItem,
} from "./dynamo";
import { assetSk, userPk } from "./keys";
import type { Asset } from "./types";

export const toAssetItem = (userId: string, asset: Asset) => ({
  pk: userPk(userId),
  sk: assetSk(asset.id),
  entityType: "asset",
  ...asset,
});

export const fromAssetItem = (item: Record<string, unknown>): Asset => ({
  id: item.id as string,
  drawingId: (item.drawingId as string | null | undefined) ?? null,
  contentType: (item.contentType as string | null | undefined) ?? null,
  size: (item.size as number | null | undefined) ?? null,
  s3Key: item.s3Key as string,
  createdAt: item.createdAt as string,
});

const assetKey = (userId: string, assetId: string) =>
  `${userId}/assets/${assetId}`;

export class AssetsRepo {
  private client;
  private tableName;

  constructor(config: CloudApiConfig) {
    this.client = createDynamoClient(config);
    this.tableName = config.tableName;
  }

  async create(
    userId: string,
    input: {
      assetId?: string;
      drawingId?: string | null;
      contentType?: string | null;
      size?: number | null;
    },
  ): Promise<Asset> {
    const now = nowIso();
    const asset: Asset = {
      id: input.assetId ?? newId(),
      drawingId: input.drawingId ?? null,
      contentType: input.contentType ?? null,
      size: input.size ?? null,
      s3Key: assetKey(userId, "placeholder"),
      createdAt: now,
    };
    asset.s3Key = assetKey(userId, asset.id);

    await putItem(this.client, {
      TableName: this.tableName,
      Item: toAssetItem(userId, asset),
      ConditionExpression: "attribute_not_exists(sk)",
    });

    return asset;
  }

  async get(userId: string, assetId: string): Promise<Asset> {
    const result = await getItem(this.client, {
      TableName: this.tableName,
      Key: {
        pk: userPk(userId),
        sk: assetSk(assetId),
      },
    });
    if (!result.Item) {
      throw notFound("Asset not found");
    }
    return fromAssetItem(result.Item as Record<string, unknown>);
  }
}
