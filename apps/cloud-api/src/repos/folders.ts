import type { CloudApiConfig } from "../config";
import { badRequest, notFound } from "../errors";
import { nowIso } from "../utils/time";
import { newId } from "../utils/ids";
import {
  createDynamoClient,
  getItem,
  putItem,
  queryItems,
  updateItem,
  deleteItem,
} from "./dynamo";
import { folderSk, userPk } from "./keys";
import type { Folder } from "./types";

export const toFolderItem = (userId: string, folder: Folder) => ({
  pk: userPk(userId),
  sk: folderSk(folder.id),
  entityType: "folder",
  ...folder,
});

export const fromFolderItem = (item: Record<string, unknown>): Folder => ({
  id: item.id as string,
  name: item.name as string,
  projectId: item.projectId as string,
  parentId: (item.parentId as string | null | undefined) ?? null,
  path: item.path as string,
  depth: item.depth as number,
  createdAt: item.createdAt as string,
  updatedAt: item.updatedAt as string,
});

const buildPath = (projectId: string, parent?: Folder | null): string => {
  if (!parent) {
    return projectId;
  }
  return `${parent.path}/${parent.id}`;
};

export class FoldersRepo {
  private client;
  private tableName;

  constructor(config: CloudApiConfig) {
    this.client = createDynamoClient(config);
    this.tableName = config.tableName;
  }

  async list(
    userId: string,
    filters: { projectId?: string; parentId?: string | null },
  ): Promise<Folder[]> {
    const result = await queryItems(this.client, {
      TableName: this.tableName,
      KeyConditionExpression: "pk = :pk and begins_with(sk, :sk)",
      ExpressionAttributeValues: {
        ":pk": userPk(userId),
        ":sk": "FOLDER#",
      },
    });
    const items = (result.Items ?? []).map(fromFolderItem);
    return items.filter((item) => {
      if (filters.projectId && item.projectId !== filters.projectId) {
        return false;
      }
      if (filters.parentId !== undefined) {
        const parentMatch = filters.parentId === null ? !item.parentId :
          item.parentId === filters.parentId;
        if (!parentMatch) {
          return false;
        }
      }
      return true;
    });
  }

  async get(userId: string, folderId: string): Promise<Folder> {
    const result = await getItem(this.client, {
      TableName: this.tableName,
      Key: {
        pk: userPk(userId),
        sk: folderSk(folderId),
      },
    });
    if (!result.Item) {
      throw notFound("Folder not found");
    }
    return fromFolderItem(result.Item as Record<string, unknown>);
  }

  async create(
    userId: string,
    input: { name: string; projectId: string; parent?: Folder | null },
  ): Promise<Folder> {
    if (!input.name.trim()) {
      throw badRequest("Folder name is required");
    }
    if (!input.projectId) {
      throw badRequest("projectId is required");
    }
    const now = nowIso();
    const folder: Folder = {
      id: newId(),
      name: input.name.trim(),
      projectId: input.projectId,
      parentId: input.parent?.id ?? null,
      path: buildPath(input.projectId, input.parent),
      depth: input.parent ? input.parent.depth + 1 : 0,
      createdAt: now,
      updatedAt: now,
    };
    await putItem(this.client, {
      TableName: this.tableName,
      Item: toFolderItem(userId, folder),
      ConditionExpression: "attribute_not_exists(sk)",
    });
    return folder;
  }

  async update(
    userId: string,
    folderId: string,
    input: { name?: string },
  ): Promise<Folder> {
    if (!input.name?.trim()) {
      throw badRequest("Folder name is required");
    }
    const now = nowIso();
    try {
      const result = await updateItem(this.client, {
        TableName: this.tableName,
        Key: {
          pk: userPk(userId),
          sk: folderSk(folderId),
        },
        UpdateExpression: "SET #name = :name, updatedAt = :updatedAt",
        ExpressionAttributeNames: {
          "#name": "name",
        },
        ExpressionAttributeValues: {
          ":name": input.name.trim(),
          ":updatedAt": now,
        },
        ConditionExpression: "attribute_exists(sk)",
        ReturnValues: "ALL_NEW",
      });
      if (!result.Attributes) {
        throw notFound("Folder not found");
      }
      return fromFolderItem(result.Attributes as Record<string, unknown>);
    } catch (error) {
      if ((error as { name?: string }).name === "ConditionalCheckFailedException") {
        throw notFound("Folder not found");
      }
      throw error;
    }
  }

  async delete(userId: string, folderId: string): Promise<void> {
    await deleteItem(this.client, {
      TableName: this.tableName,
      Key: {
        pk: userPk(userId),
        sk: folderSk(folderId),
      },
    });
  }
}
