import type { CloudApiConfig } from "../config";
import { normalizeTag, normalizeTitle } from "../utils/strings";
import { createDynamoClient, queryItems } from "./dynamo";
import { gsi2pk } from "./keys";
import type { Drawing } from "./types";

export class TagsRepo {
  private client;
  private tableName;

  constructor(config: CloudApiConfig) {
    this.client = createDynamoClient(config);
    this.tableName = config.tableName;
  }

  async listDrawingsForTag(userId: string, tag: string): Promise<Drawing[]> {
    const normalized = normalizeTag(tag);
    const result = await queryItems(this.client, {
      TableName: this.tableName,
      IndexName: "gsi2",
      KeyConditionExpression: "gsi2pk = :pk and begins_with(gsi2sk, :sk)",
      ExpressionAttributeValues: {
        ":pk": gsi2pk(userId),
        ":sk": `TAG#${normalized}`,
      },
    });
    const items = (result.Items ?? []) as Record<string, unknown>[];
    return items.map((item) => ({
      id: item.drawingId as string,
      title: item.title as string,
      projectId: item.projectId as string,
      folderId: (item.folderId as string | null | undefined) ?? null,
      tags: (item.tags as string[] | undefined) ?? [],
      isFavorite: (item.isFavorite as boolean | undefined) ?? false,
      lastOpenedAt: (item.lastOpenedAt as string | null | undefined) ?? null,
      createdAt: item.createdAt as string,
      updatedAt: item.updatedAt as string,
      version: (item.version as number | undefined) ?? 0,
      s3Key: item.s3Key as string,
      trashedAt: (item.trashedAt as string | null | undefined) ?? null,
      normalizedTitle:
        (item.normalizedTitle as string) || normalizeTitle(item.title as string),
    }));
  }
}
