import type { CloudApiConfig } from "../config";
import { notFound } from "../errors";
import { nowIso } from "../utils/time";
import { newId } from "../utils/ids";
import {
  createDynamoClient,
  putItem,
  deleteItem,
  queryItems,
  scanItems,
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
  targetType: item.targetType as Share["targetType"],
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
    input: {
      targetType: "drawing" | "project";
      targetId: string;
      expiresAt?: string | null;
    },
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

  async list(
    userId: string,
    filters?: {
      targetType?: "drawing" | "project";
      targetId?: string;
    },
  ): Promise<Share[]> {
    const shares: Share[] = [];
    let lastEvaluatedKey: Record<string, unknown> | undefined;
    const filterTerms = ["entityType = :entityType", "userId = :userId"];
    const values: Record<string, unknown> = {
      ":entityType": "share",
      ":userId": userId,
    };
    if (filters?.targetType) {
      filterTerms.push("targetType = :targetType");
      values[":targetType"] = filters.targetType;
    }
    if (filters?.targetId) {
      filterTerms.push("targetId = :targetId");
      values[":targetId"] = filters.targetId;
    }

    do {
      const result = await scanItems(this.client, {
        TableName: this.tableName,
        FilterExpression: filterTerms.join(" AND "),
        ExpressionAttributeValues: values,
        ExclusiveStartKey: lastEvaluatedKey,
      });
      const items = (result.Items ?? []) as Record<string, unknown>[];
      shares.push(...items.map(fromShareItem));
      lastEvaluatedKey = result.LastEvaluatedKey as
        | Record<string, unknown>
        | undefined;
    } while (lastEvaluatedKey);

    return shares.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async update(
    share: Share,
    input: { expiresAt: string | null },
  ): Promise<Share> {
    const next: Share = {
      ...share,
      expiresAt: input.expiresAt,
    };
    await putItem(this.client, {
      TableName: this.tableName,
      Item: toShareItem(next),
      ConditionExpression: "attribute_exists(pk) AND attribute_exists(sk)",
    });
    return next;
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
