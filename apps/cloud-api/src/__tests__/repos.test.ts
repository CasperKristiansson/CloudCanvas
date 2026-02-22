import { describe, expect, it } from "vitest";

import { toProjectItem, fromProjectItem } from "../repos/projects";
import { toFolderItem } from "../repos/folders";
import { toDrawingItem, drawingContentKey, normalizeTags } from "../repos/drawings";
import { gsi1pk, gsi1sk, gsi3pk } from "../repos/keys";

const baseProject = {
  id: "project-1",
  name: "Project",
  createdAt: "2024-01-01T00:00:00.000Z",
  updatedAt: "2024-01-01T00:00:00.000Z",
};

const baseFolder = {
  id: "folder-1",
  name: "Folder",
  projectId: "project-1",
  parentId: null,
  path: "project-1",
  depth: 0,
  createdAt: "2024-01-01T00:00:00.000Z",
  updatedAt: "2024-01-01T00:00:00.000Z",
};

const baseDrawing = {
  id: "drawing-1",
  title: "My Drawing",
  projectId: "project-1",
  folderId: null,
  tags: ["alpha", "beta"],
  createdAt: "2024-01-01T00:00:00.000Z",
  updatedAt: "2024-01-01T00:00:00.000Z",
  version: 1,
  s3Key: "user-1/drawing-1/content.json",
  trashedAt: null,
  normalizedTitle: "my drawing",
};

describe("repo mappers", () => {
  it("maps project item round-trip", () => {
    const item = toProjectItem("user-1", baseProject);
    expect(item.pk).toBe("USER#user-1");
    const project = fromProjectItem(item);
    expect(project).toEqual(baseProject);
  });

  it("maps folder item with keys", () => {
    const item = toFolderItem("user-1", baseFolder);
    expect(item.pk).toBe("USER#user-1");
    expect(item.sk).toBe("FOLDER#folder-1");
  });

  it("maps drawing item with GSIs", () => {
    const item = toDrawingItem("user-1", baseDrawing);
    expect(item.gsi1pk).toBe(gsi1pk("user-1"));
    expect(item.gsi1sk).toBe(gsi1sk(baseDrawing.updatedAt, baseDrawing.id));
    expect(item.gsi3pk).toBe(gsi3pk("user-1"));
    // Ensure we don't persist `trashedAt: null` into DynamoDB.
    expect(item).not.toHaveProperty("trashedAt");
  });

  it("builds drawing content key", () => {
    expect(drawingContentKey("user-1", "drawing-1")).toBe(
      "user-1/drawing-1/content.json",
    );
  });

  it("normalizes tags", () => {
    expect(normalizeTags(["  Alpha ", "beta", "alpha"])).toEqual([
      "alpha",
      "beta",
    ]);
  });
});
