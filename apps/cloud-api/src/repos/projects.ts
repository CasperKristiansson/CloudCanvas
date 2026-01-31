import type { CloudApiConfig } from "../config";
import { badRequest, notFound } from "../errors";
import { nowIso } from "../utils/time";
import { newId } from "../utils/ids";
import { createDynamoClient, getItem, putItem, queryItems, updateItem, deleteItem } from "./dynamo";
import { projectSk, userPk } from "./keys";
import type { Project } from "./types";

export const toProjectItem = (userId: string, project: Project) => ({
  pk: userPk(userId),
  sk: projectSk(project.id),
  entityType: "project",
  ...project,
});

export const fromProjectItem = (item: Record<string, unknown>): Project => ({
  id: item.id as string,
  name: item.name as string,
  createdAt: item.createdAt as string,
  updatedAt: item.updatedAt as string,
});

export class ProjectsRepo {
  private client;
  private tableName;

  constructor(config: CloudApiConfig) {
    this.client = createDynamoClient(config);
    this.tableName = config.tableName;
  }

  async list(userId: string): Promise<Project[]> {
    const result = await queryItems(this.client, {
      TableName: this.tableName,
      KeyConditionExpression: "pk = :pk and begins_with(sk, :sk)",
      ExpressionAttributeValues: {
        ":pk": userPk(userId),
        ":sk": "PROJECT#",
      },
    });
    return (result.Items ?? []).map(fromProjectItem);
  }

  async get(userId: string, projectId: string): Promise<Project> {
    const result = await getItem(this.client, {
      TableName: this.tableName,
      Key: {
        pk: userPk(userId),
        sk: projectSk(projectId),
      },
    });
    if (!result.Item) {
      throw notFound("Project not found");
    }
    return fromProjectItem(result.Item as Record<string, unknown>);
  }

  async create(userId: string, name: string): Promise<Project> {
    if (!name.trim()) {
      throw badRequest("Project name is required");
    }
    const now = nowIso();
    const project: Project = {
      id: newId(),
      name: name.trim(),
      createdAt: now,
      updatedAt: now,
    };
    await putItem(this.client, {
      TableName: this.tableName,
      Item: toProjectItem(userId, project),
      ConditionExpression: "attribute_not_exists(sk)",
    });
    return project;
  }

  async update(
    userId: string,
    projectId: string,
    input: { name?: string },
  ): Promise<Project> {
    if (!input.name?.trim()) {
      throw badRequest("Project name is required");
    }
    const now = nowIso();
    try {
      const result = await updateItem(this.client, {
        TableName: this.tableName,
        Key: {
          pk: userPk(userId),
          sk: projectSk(projectId),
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
        throw notFound("Project not found");
      }
      return fromProjectItem(result.Attributes as Record<string, unknown>);
    } catch (error) {
      if ((error as { name?: string }).name === "ConditionalCheckFailedException") {
        throw notFound("Project not found");
      }
      throw error;
    }
  }

  async delete(userId: string, projectId: string): Promise<void> {
    await deleteItem(this.client, {
      TableName: this.tableName,
      Key: {
        pk: userPk(userId),
        sk: projectSk(projectId),
      },
    });
  }
}
