import type { CloudApiConfig } from "../config";
import { createDynamoClient, queryItems, updateItem, deleteItem } from "./dynamo";
import { drawingSk, userPk } from "./keys";
import type { Drawing } from "./types";
import { nowIso } from "../utils/time";

export class TrashRepo {
  private client;
  private tableName;

  constructor(config: CloudApiConfig) {
    this.client = createDynamoClient(config);
    this.tableName = config.tableName;
  }

  async list(userId: string): Promise<Drawing[]> {
    const result = await queryItems(this.client, {
      TableName: this.tableName,
      KeyConditionExpression: "pk = :pk and begins_with(sk, :sk)",
      ExpressionAttributeValues: {
        ":pk": userPk(userId),
        ":sk": "DRAWING#",
        ":trashedAtType": "S",
      },
      // Historically we persisted `trashedAt: null` (DynamoDB NULL) for non-trashed drawings.
      // `attribute_exists(trashedAt)` would include those, so we require a string timestamp.
      FilterExpression: "attribute_type(trashedAt, :trashedAtType)",
    });
    return (result.Items ?? []).map((item) => ({
      id: item.id as string,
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
      normalizedTitle: item.normalizedTitle as string,
    }));
  }

  async restore(userId: string, drawingId: string): Promise<void> {
    await updateItem(this.client, {
      TableName: this.tableName,
      Key: {
        pk: userPk(userId),
        sk: drawingSk(drawingId),
      },
      UpdateExpression: "REMOVE trashedAt SET updatedAt = :updatedAt",
      ExpressionAttributeValues: {
        ":updatedAt": nowIso(),
      },
      ConditionExpression: "attribute_exists(sk)",
    });
  }

  async purge(userId: string, drawingId: string): Promise<void> {
    await deleteItem(this.client, {
      TableName: this.tableName,
      Key: {
        pk: userPk(userId),
        sk: drawingSk(drawingId),
      },
    });
  }
}
