import type { CloudApiConfig } from "../config";
import { badRequest, notFound } from "../errors";
import { nowIso } from "../utils/time";
import { newId } from "../utils/ids";
import { normalizeTag, normalizeTitle } from "../utils/strings";
import {
  createDynamoClient,
  getItem,
  putItem,
  queryItems,
  updateItem,
  deleteItem,
  transactWrite,
} from "./dynamo";
import {
  drawingSk,
  gsi1pk,
  gsi1sk,
  gsi2pk,
  gsi2sk,
  gsi3pk,
  gsi3sk,
  userPk,
} from "./keys";
import type { Drawing } from "./types";

const DRAWING_PREFIX = "DRAWING#";
const TAG_PREFIX = "TAG#";

export const drawingContentKey = (userId: string, drawingId: string): string =>
  `${userId}/${drawingId}/content.json`;

export const normalizeTags = (tags?: string[]): string[] => {
  if (!tags) {
    return [];
  }
  const normalized = tags
    .map((tag) => normalizeTag(tag))
    .filter((tag) => tag.length > 0);
  return Array.from(new Set(normalized)).sort();
};

export const toDrawingItem = (userId: string, drawing: Drawing) => ({
  pk: userPk(userId),
  sk: drawingSk(drawing.id),
  entityType: "drawing",
  gsi1pk: gsi1pk(userId),
  gsi1sk: gsi1sk(drawing.updatedAt, drawing.id),
  gsi3pk: gsi3pk(userId),
  gsi3sk: gsi3sk(drawing.normalizedTitle, drawing.id),
  ...(() => {
    // Avoid persisting `NULL` values for `trashedAt` in DynamoDB:
    // `attribute_exists(trashedAt)` would treat NULL as "exists" and pollute trash queries.
    const next = { ...drawing } as Record<string, unknown>;
    if (!drawing.trashedAt) {
      delete next.trashedAt;
    }
    return next;
  })(),
});

export const toTagIndexItem = (userId: string, drawing: Drawing, tag: string) => ({
  pk: userPk(userId),
  sk: `${TAG_PREFIX}${tag}#${drawing.id}`,
  entityType: "tag-index",
  gsi2pk: gsi2pk(userId),
  gsi2sk: gsi2sk(tag, drawing.id),
  tag,
  drawingId: drawing.id,
  projectId: drawing.projectId,
  folderId: drawing.folderId ?? null,
  title: drawing.title,
  tags: drawing.tags,
  isFavorite: drawing.isFavorite ?? false,
  lastOpenedAt: drawing.lastOpenedAt ?? null,
  createdAt: drawing.createdAt,
  updatedAt: drawing.updatedAt,
  version: drawing.version,
  s3Key: drawing.s3Key,
  normalizedTitle: drawing.normalizedTitle,
  trashedAt: drawing.trashedAt ?? null,
});

export const fromDrawingItem = (item: Record<string, unknown>): Drawing => ({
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
});

export class DrawingsRepo {
  private client;
  private tableName;

  constructor(config: CloudApiConfig) {
    this.client = createDynamoClient(config);
    this.tableName = config.tableName;
  }

  async list(userId: string, filters: {
    projectId?: string;
    folderId?: string | null;
    tag?: string;
    query?: string;
  }): Promise<Drawing[]> {
    if (filters.query) {
      const normalized = normalizeTitle(filters.query);
      const tagFilter = filters.tag ? normalizeTag(filters.tag) : null;
      const result = await queryItems(this.client, {
        TableName: this.tableName,
        IndexName: "gsi3",
        KeyConditionExpression: "gsi3pk = :pk and begins_with(gsi3sk, :sk)",
        ExpressionAttributeValues: {
          ":pk": gsi3pk(userId),
          ":sk": `TITLE#${normalized}`,
        },
      });
      const items = (result.Items ?? []).map(fromDrawingItem);
      return items.filter((item) => {
        if (item.trashedAt) {
          return false;
        }
        if (tagFilter && !item.tags.includes(tagFilter)) {
          return false;
        }
        if (filters.projectId && item.projectId !== filters.projectId) {
          return false;
        }
        if (filters.folderId !== undefined) {
          const folderMatch = filters.folderId === null ? !item.folderId :
            item.folderId === filters.folderId;
          if (!folderMatch) {
            return false;
          }
        }
        return true;
      });
    }

    if (filters.tag) {
      const tag = normalizeTag(filters.tag);
      const result = await queryItems(this.client, {
        TableName: this.tableName,
        IndexName: "gsi2",
        KeyConditionExpression: "gsi2pk = :pk and begins_with(gsi2sk, :sk)",
        ExpressionAttributeValues: {
          ":pk": gsi2pk(userId),
          ":sk": `TAG#${tag}`,
        },
      });
      const items = (result.Items ?? []) as Record<string, unknown>[];
      const drawings = items.map((item) => ({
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
        normalizedTitle: (item.normalizedTitle as string) || normalizeTitle(item.title as string),
      }));
      return drawings.filter((item) => {
        if (item.trashedAt) {
          return false;
        }
        if (filters.projectId && item.projectId !== filters.projectId) {
          return false;
        }
        if (filters.folderId !== undefined) {
          const folderMatch = filters.folderId === null ? !item.folderId :
            item.folderId === filters.folderId;
          if (!folderMatch) {
            return false;
          }
        }
        return true;
      });
    }

    const result = await queryItems(this.client, {
      TableName: this.tableName,
      KeyConditionExpression: "pk = :pk and begins_with(sk, :sk)",
      ExpressionAttributeValues: {
        ":pk": userPk(userId),
        ":sk": DRAWING_PREFIX,
      },
    });
    const items = (result.Items ?? []).map(fromDrawingItem);
    return items.filter((item) => {
      if (item.trashedAt) {
        return false;
      }
      if (filters.projectId && item.projectId !== filters.projectId) {
        return false;
      }
      if (filters.folderId !== undefined) {
        const folderMatch = filters.folderId === null ? !item.folderId :
          item.folderId === filters.folderId;
        if (!folderMatch) {
          return false;
        }
      }
      return true;
    });
  }

  async get(userId: string, drawingId: string): Promise<Drawing> {
    const result = await getItem(this.client, {
      TableName: this.tableName,
      Key: {
        pk: userPk(userId),
        sk: drawingSk(drawingId),
      },
    });
    if (!result.Item) {
      throw notFound("Drawing not found");
    }
    return fromDrawingItem(result.Item as Record<string, unknown>);
  }

  async create(userId: string, input: {
    title: string;
    projectId: string;
    folderId?: string | null;
    tags?: string[];
  }): Promise<Drawing> {
    if (!input.title.trim()) {
      throw badRequest("Drawing title is required");
    }
    if (!input.projectId) {
      throw badRequest("projectId is required");
    }
    const now = nowIso();
    const tags = normalizeTags(input.tags);
    const drawing: Drawing = {
      id: newId(),
      title: input.title.trim(),
      projectId: input.projectId,
      folderId: input.folderId ?? null,
      tags,
      isFavorite: false,
      lastOpenedAt: null,
      createdAt: now,
      updatedAt: now,
      version: 0,
      s3Key: drawingContentKey(userId, "placeholder"),
      trashedAt: null,
      normalizedTitle: normalizeTitle(input.title),
    };
    drawing.s3Key = drawingContentKey(userId, drawing.id);

    const tagItems = tags.map((tag) => toTagIndexItem(userId, drawing, tag));

    await transactWrite(this.client, {
      TransactItems: [
        {
          Put: {
            TableName: this.tableName,
            Item: toDrawingItem(userId, drawing),
            ConditionExpression: "attribute_not_exists(sk)",
          },
        },
        ...tagItems.map((item) => ({
          Put: {
            TableName: this.tableName,
            Item: item,
          },
        })),
      ],
    });

    return drawing;
  }

  async update(
    userId: string,
    drawingId: string,
    input: {
      title?: string;
      projectId?: string;
      folderId?: string | null;
      tags?: string[];
      isFavorite?: boolean;
      lastOpenedAt?: string | null;
    },
  ): Promise<Drawing> {
    const existing = await this.get(userId, drawingId);
    const updatedAt = nowIso();
    const updatedTitle = input.title?.trim() ?? existing.title;
    const normalizedTitle = normalizeTitle(updatedTitle);
    const tags = input.tags ? normalizeTags(input.tags) : existing.tags;

    const next: Drawing = {
      ...existing,
      title: updatedTitle,
      normalizedTitle,
      projectId: input.projectId ?? existing.projectId,
      folderId:
        input.folderId === undefined ? existing.folderId ?? null : input.folderId,
      tags,
      isFavorite:
        input.isFavorite === undefined ? existing.isFavorite ?? false : input.isFavorite,
      lastOpenedAt:
        input.lastOpenedAt === undefined
          ? existing.lastOpenedAt ?? null
          : input.lastOpenedAt,
      updatedAt,
    };

    const removedTags = existing.tags.filter((tag) => !tags.includes(tag));
    const upsertTags = tags;

    if (removedTags.length > 0 || upsertTags.length > 0) {
      const deleteOld = removedTags.map((tag) => ({
        Delete: {
          TableName: this.tableName,
          Key: {
            pk: userPk(userId),
            sk: `${TAG_PREFIX}${tag}#${drawingId}`,
          },
        },
      }));
      const putNew = upsertTags.map((tag) => ({
        Put: {
          TableName: this.tableName,
          Item: toTagIndexItem(userId, next, tag),
        },
      }));

      await transactWrite(this.client, {
        TransactItems: [
          {
            Put: {
              TableName: this.tableName,
              Item: toDrawingItem(userId, next),
              ConditionExpression: "attribute_exists(sk)",
            },
          },
          ...deleteOld,
          ...putNew,
        ],
      });
    } else {
      await putItem(this.client, {
        TableName: this.tableName,
        Item: toDrawingItem(userId, next),
        ConditionExpression: "attribute_exists(sk)",
      });
    }

    return next;
  }

  async touchContent(
    userId: string,
    drawingId: string,
    update: { version?: number; updatedAt?: string },
  ): Promise<Drawing> {
    const now = update.updatedAt ?? nowIso();
    const existing = await this.get(userId, drawingId);
    const version = update.version ?? existing.version + 1;
    const result = await updateItem(this.client, {
      TableName: this.tableName,
      Key: {
        pk: userPk(userId),
        sk: drawingSk(drawingId),
      },
      UpdateExpression: "SET updatedAt = :updatedAt, version = :version",
      ExpressionAttributeValues: {
        ":updatedAt": now,
        ":version": version,
      },
      ConditionExpression: "attribute_exists(sk)",
      ReturnValues: "ALL_NEW",
    });
    if (!result.Attributes) {
      throw notFound("Drawing not found");
    }
    const updated = fromDrawingItem(result.Attributes as Record<string, unknown>);
    if (updated.tags.length > 0) {
      await Promise.all(
        updated.tags.map((tag) =>
          putItem(this.client, {
            TableName: this.tableName,
            Item: toTagIndexItem(userId, updated, tag),
          }),
        ),
      );
    }
    return updated;
  }

  async trash(userId: string, drawingId: string): Promise<Drawing> {
    const updatedAt = nowIso();
    try {
      const result = await updateItem(this.client, {
        TableName: this.tableName,
        Key: {
          pk: userPk(userId),
          sk: drawingSk(drawingId),
        },
        UpdateExpression: "SET trashedAt = :trashedAt, updatedAt = :updatedAt",
        ExpressionAttributeValues: {
          ":trashedAt": updatedAt,
          ":updatedAt": updatedAt,
        },
        ConditionExpression: "attribute_exists(sk)",
        ReturnValues: "ALL_NEW",
      });
      if (!result.Attributes) {
        throw notFound("Drawing not found");
      }
      const updated = fromDrawingItem(
        result.Attributes as Record<string, unknown>,
      );
      if (updated.tags.length > 0) {
        await Promise.all(
          updated.tags.map((tag) =>
            putItem(this.client, {
              TableName: this.tableName,
              Item: toTagIndexItem(userId, updated, tag),
            }),
          ),
        );
      }
      return updated;
    } catch (error) {
      if ((error as { name?: string }).name === "ConditionalCheckFailedException") {
        throw notFound("Drawing not found");
      }
      throw error;
    }
  }

  async restore(userId: string, drawingId: string): Promise<Drawing> {
    const updatedAt = nowIso();
    try {
      const result = await updateItem(this.client, {
        TableName: this.tableName,
        Key: {
          pk: userPk(userId),
          sk: drawingSk(drawingId),
        },
        UpdateExpression: "REMOVE trashedAt SET updatedAt = :updatedAt",
        ExpressionAttributeValues: {
          ":updatedAt": updatedAt,
        },
        ConditionExpression: "attribute_exists(sk)",
        ReturnValues: "ALL_NEW",
      });
      if (!result.Attributes) {
        throw notFound("Drawing not found");
      }
      const updated = fromDrawingItem(
        result.Attributes as Record<string, unknown>,
      );
      if (updated.tags.length > 0) {
        await Promise.all(
          updated.tags.map((tag) =>
            putItem(this.client, {
              TableName: this.tableName,
              Item: toTagIndexItem(userId, updated, tag),
            }),
          ),
        );
      }
      return updated;
    } catch (error) {
      if ((error as { name?: string }).name === "ConditionalCheckFailedException") {
        throw notFound("Drawing not found");
      }
      throw error;
    }
  }

  async remove(userId: string, drawingId: string): Promise<Drawing> {
    const existing = await this.get(userId, drawingId);
    const tagDeletes = existing.tags.map((tag) => ({
      Delete: {
        TableName: this.tableName,
        Key: {
          pk: userPk(userId),
          sk: `${TAG_PREFIX}${tag}#${drawingId}`,
        },
      },
    }));

    await transactWrite(this.client, {
      TransactItems: [
        {
          Delete: {
            TableName: this.tableName,
            Key: {
              pk: userPk(userId),
              sk: drawingSk(drawingId),
            },
            ConditionExpression: "attribute_exists(sk)",
          },
        },
        ...tagDeletes,
      ],
    });

    return existing;
  }
}
