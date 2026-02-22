import { getValidTokens } from "../auth/auth";

export type CloudApiError = {
  code: string;
  message: string;
  details?: Record<string, unknown> | string;
};

export class CloudApiRequestError extends Error {
  status: number;
  error?: CloudApiError;

  constructor(status: number, message: string, error?: CloudApiError) {
    super(message);
    this.status = status;
    this.error = error;
  }
}

const baseUrl = (() => {
  const raw = import.meta.env.VITE_CLOUD_API_BASE_URL || "";
  if (!raw) {
    return "";
  }
  return raw.endsWith("/") ? raw.slice(0, -1) : raw;
})();

const toUrl = (path: string) => {
  if (!baseUrl) {
    throw new Error("VITE_CLOUD_API_BASE_URL is not configured");
  }
  if (path.startsWith("/")) {
    return `${baseUrl}${path}`;
  }
  return `${baseUrl}/${path}`;
};

const request = async <T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean } = {},
): Promise<T> => {
  const headers = new Headers(options.headers || {});
  headers.set("content-type", "application/json");

  if (!options.skipAuth) {
    const tokens = await getValidTokens();
    if (!tokens) {
      throw new Error("Not authenticated");
    }
    // Our Lambda verifier expects Cognito `aud` to match the app client id.
    // Cognito access tokens don't always include `aud` (they use `client_id`),
    // so prefer the id token for now to avoid `invalid_token`/401 responses.
    headers.set("authorization", `Bearer ${tokens.idToken || tokens.accessToken}`);
  }

  const response = await fetch(toUrl(path), {
    ...options,
    headers,
  });

  const text = await response.text();
  const payload = text ? (JSON.parse(text) as any) : null;

  if (!response.ok) {
    throw new CloudApiRequestError(
      response.status,
      payload?.error?.message || payload?.message || response.statusText,
      payload?.error,
    );
  }

  if (payload?.data !== undefined) {
    return payload.data as T;
  }

  return payload as T;
};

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

export const cloudApi = {
  async getProjects() {
    return request<{ projects: Project[] }>("/projects");
  },
  async createProject(name: string) {
    return request<{ project: Project }>("/projects", {
      method: "POST",
      body: JSON.stringify({ name }),
    });
  },
  async updateProject(id: string, name: string) {
    return request<{ project: Project }>(`/projects/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ name }),
    });
  },
  async deleteProject(id: string) {
    return request<void>(`/projects/${id}`, { method: "DELETE" });
  },
  async getFolders(params: { projectId?: string; parentId?: string | null }) {
    const query = new URLSearchParams();
    if (params.projectId) {
      query.set("projectId", params.projectId);
    }
    if (params.parentId !== undefined) {
      query.set("parentId", params.parentId ?? "null");
    }
    const suffix = query.toString();
    return request<{ folders: Folder[] }>(
      `/folders${suffix ? `?${suffix}` : ""}`,
    );
  },
  async createFolder(input: {
    name: string;
    projectId: string;
    parentId?: string | null;
  }) {
    return request<{ folder: Folder }>("/folders", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
  async updateFolder(id: string, name: string) {
    return request<{ folder: Folder }>(`/folders/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ name }),
    });
  },
  async deleteFolder(id: string) {
    return request<void>(`/folders/${id}`, { method: "DELETE" });
  },
  async getDrawings(params: {
    projectId?: string;
    folderId?: string | null;
    tag?: string;
    q?: string;
  }) {
    const query = new URLSearchParams();
    if (params.projectId) {
      query.set("projectId", params.projectId);
    }
    if (params.folderId !== undefined) {
      query.set("folderId", params.folderId ?? "null");
    }
    if (params.tag) {
      query.set("tag", params.tag);
    }
    if (params.q) {
      query.set("q", params.q);
    }
    const suffix = query.toString();
    return request<{ drawings: Drawing[] }>(
      `/drawings${suffix ? `?${suffix}` : ""}`,
    );
  },
  async createDrawing(input: {
    title: string;
    projectId: string;
    folderId?: string | null;
    tags?: string[];
  }) {
    return request<{ drawing: Drawing }>("/drawings", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
  async updateDrawing(
    id: string,
    input: {
      title?: string;
      projectId?: string;
      folderId?: string | null;
      tags?: string[];
      isFavorite?: boolean;
      lastOpenedAt?: string | null;
    },
  ) {
    return request<{ drawing: Drawing }>(`/drawings/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  },
  async deleteDrawing(id: string) {
    return request<{ drawing: Drawing }>(`/drawings/${id}`, {
      method: "DELETE",
    });
  },
  async getTrash() {
    return request<{ drawings: Drawing[] }>("/trash");
  },
  async restoreTrash(id: string) {
    return request<{ drawing: Drawing }>(`/trash/${id}/restore`, {
      method: "POST",
    });
  },
  async deleteTrash(id: string) {
    return request<{ deleted: boolean }>(`/trash/${id}`, {
      method: "DELETE",
    });
  },
  async getDrawingContent(id: string) {
    return request<{ drawingId: string; content: unknown }>(
      `/drawings/${id}/content`,
    );
  },
  async putDrawingContent(id: string, content: unknown, version?: number) {
    return request<{ drawing: Drawing }>(`/drawings/${id}/content`, {
      method: "PUT",
      body: JSON.stringify({ content, version }),
    });
  },
  async createAsset(input: {
    assetId?: string;
    drawingId?: string | null;
    contentType?: string | null;
    size?: number | null;
  }) {
    return request<{ asset: Asset; uploadUrl: string }>("/assets", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
  async getAsset(id: string) {
    return request<{ asset: Asset; downloadUrl: string }>(`/assets/${id}`);
  },
  async createShare(input: {
    targetType: "drawing" | "project";
    targetId: string;
    expiresAt?: string;
  }) {
    return request<{ share: Share }>("/share", {
      method: "POST",
      body: JSON.stringify(input),
    });
  },
  async listShares(params?: { targetType?: "drawing" | "project"; targetId?: string }) {
    const query = new URLSearchParams();
    if (params?.targetType) {
      query.set("targetType", params.targetType);
    }
    if (params?.targetId) {
      query.set("targetId", params.targetId);
    }
    const suffix = query.toString();
    return request<{ shares: Share[] }>(`/share${suffix ? `?${suffix}` : ""}`);
  },
  async updateShare(id: string, input: { expiresAt: string | null }) {
    return request<{ share: Share }>(`/share/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input),
    });
  },
  async deleteShare(id: string) {
    return request<{ deleted: boolean }>(`/share/${id}`, {
      method: "DELETE",
    });
  },
  async getShare(id: string) {
    return request<{
      share: Share;
      drawing?: Drawing;
      drawings?: Drawing[];
      content?: unknown;
    }>(`/share/${id}`, { skipAuth: true });
  },
  async getShareDrawing(shareId: string, drawingId: string) {
    return request<{ share: Share; drawing: Drawing; content: unknown }>(
      `/share/${shareId}/drawings/${drawingId}`,
      { skipAuth: true },
    );
  },
  async getShareAsset(shareId: string, assetId: string) {
    return request<{ asset: Asset; downloadUrl: string }>(
      `/share/${shareId}/assets/${assetId}`,
      { skipAuth: true },
    );
  },
};
