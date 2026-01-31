import type { CloudApiConfig } from "../config";
import { notFound } from "../errors";
import { nowIso } from "../utils/time";
import { newId } from "../utils/ids";
import {
  createDynamoClient,
  putItem,
  deleteItem,
  queryItems,
} from "./dynamo";
import { sharePk, shareSk } from "./keys";
import type { Share } from "./types";

export const toShareItem = (share: Share) => ({
  pk: sharePk(share.id),
  sk: shareSk(share.targetType, share.targetId),
  entityType: "share",
  ...share,
});

export const fromShareItem = (item: Record<string, unknown>): Share => ({
  id: item.id as string,
  targetType: item.targetType as string,
  targetId: item.targetId as string,
  userId: item.userId as string,
  permissions: "READ",
  createdAt: item.createdAt as string,
  expiresAt: (item.expiresAt as string | null | undefined) ?? null,
});

export class SharesRepo {
  private client;
  private tableName;

  constructor(config: CloudApiConfig) {
    this.client = createDynamoClient(config);
    this.tableName = config.tableName;
  }

  async create(
    userId: string,
    input: { targetType: string; targetId: string; expiresAt?: string | null },
  ): Promise<Share> {
    const now = nowIso();
    const share: Share = {
      id: newId(),
      targetType: input.targetType,
      targetId: input.targetId,
      userId,
      permissions: "READ",
      createdAt: now,
      expiresAt: input.expiresAt ?? null,
    };
    await putItem(this.client, {
      TableName: this.tableName,
      Item: toShareItem(share),
      ConditionExpression: "attribute_not_exists(sk)",
    });
    return share;
  }

  async get(shareId: string): Promise<Share> {
    const result = await queryItems(this.client, {
      TableName: this.tableName,
      KeyConditionExpression: "pk = :pk",
      ExpressionAttributeValues: {
        ":pk": sharePk(shareId),
      },
      Limit: 1,
    });
    const item = result.Items?.[0];
    if (!item) {
      throw notFound("Share not found");
    }
    return fromShareItem(item as Record<string, unknown>);
  }

  async delete(share: Share): Promise<void> {
    await deleteItem(this.client, {
      TableName: this.tableName,
      Key: {
        pk: sharePk(share.id),
        sk: shareSk(share.targetType, share.targetId),
      },
    });
  }
}
