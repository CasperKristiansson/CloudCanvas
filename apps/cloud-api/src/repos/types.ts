export type Project = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
};

export type Folder = {
  id: string;
  name: string;
  projectId: string;
  parentId?: string | null;
  path: string;
  depth: number;
  createdAt: string;
  updatedAt: string;
};

export type Drawing = {
  id: string;
  title: string;
  projectId: string;
  folderId?: string | null;
  tags: string[];
  isFavorite?: boolean;
  lastOpenedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  version: number;
  s3Key: string;
  trashedAt?: string | null;
  normalizedTitle: string;
};

export type Asset = {
  id: string;
  drawingId?: string | null;
  contentType?: string | null;
  size?: number | null;
  s3Key: string;
  createdAt: string;
};

export type Share = {
  id: string;
  targetType: "drawing" | "project";
  targetId: string;
  userId: string;
  permissions: "READ";
  createdAt: string;
  expiresAt?: string | null;
};
