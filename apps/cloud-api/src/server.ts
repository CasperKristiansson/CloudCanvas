import type {
  APIGatewayProxyEventV2,
  APIGatewayProxyResultV2,
} from "aws-lambda";
import { z } from "zod";

import { loadConfig } from "./config";
import {
  ApiError,
  badRequest,
  forbidden,
  notFound,
  serverError,
} from "./errors";
import {
  created,
  errorResponse,
  json,
  noContent,
  ok,
  parseJsonBody,
  normalizePath,
  stripBasePath,
} from "./http";
import { authenticate, requireAuth, type AuthResult } from "./auth/jwt";
import { matchPath } from "./utils/router";
import { ProjectsRepo } from "./repos/projects";
import { FoldersRepo } from "./repos/folders";
import { DrawingsRepo } from "./repos/drawings";
import { AssetsRepo } from "./repos/assets";
import { SharesRepo } from "./repos/shares";
import { TagsRepo } from "./repos/tags";
import { TrashRepo } from "./repos/trash";
import { S3Store } from "./services/s3";
import {
  projectCreateSchema,
  projectUpdateSchema,
} from "./validators/projects";
import {
  folderCreateSchema,
  folderListQuerySchema,
  folderUpdateSchema,
} from "./validators/folders";
import {
  drawingContentSchema,
  drawingCreateSchema,
  drawingListQuerySchema,
  drawingUpdateSchema,
} from "./validators/drawings";
import { assetCreateSchema } from "./validators/assets";
import { shareCreateSchema } from "./validators/shares";

const MAX_DRAWING_BYTES = 5 * 1024 * 1024;
const MAX_ASSET_BYTES = 15 * 1024 * 1024;

export type Dependencies = {
  projectsRepo: ProjectsRepo;
  foldersRepo: FoldersRepo;
  drawingsRepo: DrawingsRepo;
  assetsRepo: AssetsRepo;
  sharesRepo: SharesRepo;
  tagsRepo: TagsRepo;
  trashRepo: TrashRepo;
  s3Store: S3Store;
  trashRetentionDays?: number;
};

type RouteContext = {
  event: APIGatewayProxyEventV2;
  params: Record<string, string>;
  requestId: string;
  auth?: AuthResult | null;
};

type RouteHandler = (context: RouteContext) => Promise<APIGatewayProxyResultV2>;

type Route = {
  method: string;
  path: string;
  auth: "required" | "optional" | "none";
  handler: RouteHandler;
};

const parseBody = <T extends z.ZodTypeAny>(
  event: APIGatewayProxyEventV2,
  schema: T,
): z.infer<T> => {
  let body: Record<string, unknown> = {};
  try {
    body = parseJsonBody(event) ?? {};
  } catch {
    throw badRequest("Invalid JSON body");
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    throw badRequest("Invalid request body", {
      issues: result.error.issues,
    });
  }
  return result.data;
};

const parseQuery = <T extends z.ZodTypeAny>(
  event: APIGatewayProxyEventV2,
  schema: T,
): z.infer<T> => {
  const query = event.queryStringParameters ?? {};
  const result = schema.safeParse(query);
  if (!result.success) {
    throw badRequest("Invalid query parameters", {
      issues: result.error.issues,
    });
  }
  return result.data;
};

const getBodyString = (event: APIGatewayProxyEventV2): string => {
  if (!event.body) {
    return "";
  }
  return event.isBase64Encoded
    ? Buffer.from(event.body, "base64").toString("utf8")
    : event.body;
};

const parseEpoch = (value?: string | null): number | null => {
  if (!value) {
    return null;
  }
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
};

const pruneExpiredTrash = async (
  userId: string,
  drawings: Array<{ id: string; s3Key: string; trashedAt?: string | null }>,
  deps: Dependencies,
) => {
  const retentionDays = deps.trashRetentionDays;
  if (!retentionDays || retentionDays <= 0) {
    return drawings;
  }
  const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
  const expired = drawings.filter((drawing) => {
    const trashedAt = parseEpoch(drawing.trashedAt);
    return trashedAt !== null && trashedAt < cutoff;
  });
  const expiredIds = new Set(expired.map((drawing) => drawing.id));
  const kept = drawings.filter((drawing) => !expiredIds.has(drawing.id));
  if (expired.length === 0) {
    return drawings;
  }
  await Promise.all(
    expired.map(async (drawing) => {
      try {
        await deps.drawingsRepo.remove(userId, drawing.id);
        await deps.s3Store.deleteDrawingJson(drawing.s3Key);
      } catch {
        // best-effort cleanup; ignore failures to keep list responsive
      }
    }),
  );
  return kept;
};

const ensureOwner = (auth: AuthResult | null | undefined, ownerId: string) => {
  if (!auth || auth.userId !== ownerId) {
    throw forbidden("Share does not belong to user");
  }
};

const createRoutes = (deps: Dependencies): Route[] => [
  {
    method: "GET",
    path: "/health",
    auth: "none",
    handler: async () =>
      json(200, {
        ok: true,
        service: "cloud-api",
        version: "0.1.0",
      }),
  },
  {
    method: "GET",
    path: "/projects",
    auth: "required",
    handler: async ({ auth, requestId }) => {
      const projects = await deps.projectsRepo.list(auth!.userId);
      return ok({ projects }, requestId);
    },
  },
  {
    method: "POST",
    path: "/projects",
    auth: "required",
    handler: async ({ auth, event, requestId }) => {
      const input = parseBody(event, projectCreateSchema);
      const project = await deps.projectsRepo.create(auth!.userId, input.name);
      return created({ project }, requestId);
    },
  },
  {
    method: "PATCH",
    path: "/projects/:id",
    auth: "required",
    handler: async ({ auth, event, params, requestId }) => {
      const input = parseBody(event, projectUpdateSchema);
      const project = await deps.projectsRepo.update(
        auth!.userId,
        params.id,
        input,
      );
      return ok({ project }, requestId);
    },
  },
  {
    method: "DELETE",
    path: "/projects/:id",
    auth: "required",
    handler: async ({ auth, params }) => {
      await deps.projectsRepo.delete(auth!.userId, params.id);
      return noContent();
    },
  },
  {
    method: "GET",
    path: "/folders",
    auth: "required",
    handler: async ({ auth, event, requestId }) => {
      const query = parseQuery(event, folderListQuerySchema);
      const parentId =
        query.parentId === "null" ? null : query.parentId ?? undefined;
      const folders = await deps.foldersRepo.list(auth!.userId, {
        projectId: query.projectId,
        parentId,
      });
      return ok({ folders }, requestId);
    },
  },
  {
    method: "POST",
    path: "/folders",
    auth: "required",
    handler: async ({ auth, event, requestId }) => {
      const input = parseBody(event, folderCreateSchema);
      await deps.projectsRepo.get(auth!.userId, input.projectId);
      const parent = input.parentId
        ? await deps.foldersRepo.get(auth!.userId, input.parentId)
        : null;
      if (parent && parent.projectId !== input.projectId) {
        throw badRequest("Parent folder is not in the project");
      }
      const folder = await deps.foldersRepo.create(auth!.userId, {
        name: input.name,
        projectId: input.projectId,
        parent,
      });
      return created({ folder }, requestId);
    },
  },
  {
    method: "PATCH",
    path: "/folders/:id",
    auth: "required",
    handler: async ({ auth, event, params, requestId }) => {
      const input = parseBody(event, folderUpdateSchema);
      const folder = await deps.foldersRepo.update(
        auth!.userId,
        params.id,
        input,
      );
      return ok({ folder }, requestId);
    },
  },
  {
    method: "DELETE",
    path: "/folders/:id",
    auth: "required",
    handler: async ({ auth, params }) => {
      await deps.foldersRepo.delete(auth!.userId, params.id);
      return noContent();
    },
  },
  {
    method: "GET",
    path: "/drawings",
    auth: "required",
    handler: async ({ auth, event, requestId }) => {
      const query = parseQuery(event, drawingListQuerySchema);
      const folderId =
        query.folderId === "null" ? null : query.folderId ?? undefined;
      const drawings = await deps.drawingsRepo.list(auth!.userId, {
        projectId: query.projectId,
        folderId,
        tag: query.tag,
        query: query.q,
      });
      return ok({ drawings }, requestId);
    },
  },
  {
    method: "POST",
    path: "/drawings",
    auth: "required",
    handler: async ({ auth, event, requestId }) => {
      const input = parseBody(event, drawingCreateSchema);
      await deps.projectsRepo.get(auth!.userId, input.projectId);
      if (input.folderId) {
        const folder = await deps.foldersRepo.get(auth!.userId, input.folderId);
        if (folder.projectId !== input.projectId) {
          throw badRequest("Folder is not in the project");
        }
      }
      const drawing = await deps.drawingsRepo.create(auth!.userId, {
        title: input.title,
        projectId: input.projectId,
        folderId: input.folderId ?? null,
        tags: input.tags,
      });
      return created({ drawing }, requestId);
    },
  },
  {
    method: "GET",
    path: "/drawings/:id",
    auth: "required",
    handler: async ({ auth, params, requestId }) => {
      const drawing = await deps.drawingsRepo.get(auth!.userId, params.id);
      return ok({ drawing }, requestId);
    },
  },
  {
    method: "PATCH",
    path: "/drawings/:id",
    auth: "required",
    handler: async ({ auth, event, params, requestId }) => {
      const input = parseBody(event, drawingUpdateSchema);
      if (input.projectId) {
        await deps.projectsRepo.get(auth!.userId, input.projectId);
      }
      if (input.folderId !== undefined && input.folderId !== null) {
        const folder = await deps.foldersRepo.get(auth!.userId, input.folderId);
        if (input.projectId && folder.projectId !== input.projectId) {
          throw badRequest("Folder is not in the project");
        }
      }
      const drawing = await deps.drawingsRepo.update(
        auth!.userId,
        params.id,
        input,
      );
      return ok({ drawing }, requestId);
    },
  },
  {
    method: "PUT",
    path: "/drawings/:id/content",
    auth: "required",
    handler: async ({ auth, event, params, requestId }) => {
      const rawBody = getBodyString(event);
      if (!rawBody) {
        throw badRequest("Missing content payload");
      }
      if (Buffer.byteLength(rawBody, "utf8") > MAX_DRAWING_BYTES) {
        throw new ApiError(413, "payload_too_large", "Drawing payload too large");
      }
      let parsed: Record<string, unknown> | undefined;
      try {
        parsed = JSON.parse(rawBody) as Record<string, unknown>;
      } catch (error) {
        throw badRequest("Invalid JSON payload");
      }
      const contentInput = drawingContentSchema.safeParse(parsed);
      const content = contentInput.success && contentInput.data.content !== undefined
        ? contentInput.data.content
        : parsed;
      const version =
        contentInput.success && typeof contentInput.data.version === "number"
          ? contentInput.data.version
          : undefined;

      const contentString =
        typeof content === "string" ? content : JSON.stringify(content);
      if (Buffer.byteLength(contentString, "utf8") > MAX_DRAWING_BYTES) {
        throw new ApiError(413, "payload_too_large", "Drawing payload too large");
      }
      const drawing = await deps.drawingsRepo.get(auth!.userId, params.id);
      await deps.s3Store.putDrawingJson(drawing.s3Key, contentString);
      const updated = await deps.drawingsRepo.touchContent(auth!.userId, params.id, {
        version,
      });
      return ok({ drawing: updated }, requestId);
    },
  },
  {
    method: "GET",
    path: "/drawings/:id/content",
    auth: "required",
    handler: async ({ auth, params, requestId }) => {
      const drawing = await deps.drawingsRepo.get(auth!.userId, params.id);
      const contentString = await deps.s3Store.getDrawingJson(drawing.s3Key);
      let content: unknown = contentString;
      try {
        content = JSON.parse(contentString);
      } catch {
        content = contentString;
      }
      return ok({ drawingId: drawing.id, content }, requestId);
    },
  },
  {
    method: "DELETE",
    path: "/drawings/:id",
    auth: "required",
    handler: async ({ auth, params, requestId }) => {
      const drawing = await deps.drawingsRepo.trash(auth!.userId, params.id);
      return ok({ drawing }, requestId);
    },
  },
  {
    method: "GET",
    path: "/trash",
    auth: "required",
    handler: async ({ auth, requestId }) => {
      const drawings = await deps.trashRepo.list(auth!.userId);
      const filtered = await pruneExpiredTrash(auth!.userId, drawings, deps);
      return ok({ drawings: filtered }, requestId);
    },
  },
  {
    method: "POST",
    path: "/trash/:id/restore",
    auth: "required",
    handler: async ({ auth, params, requestId }) => {
      const drawing = await deps.drawingsRepo.restore(auth!.userId, params.id);
      return ok({ drawing }, requestId);
    },
  },
  {
    method: "DELETE",
    path: "/trash/:id",
    auth: "required",
    handler: async ({ auth, params, requestId }) => {
      const drawing = await deps.drawingsRepo.remove(auth!.userId, params.id);
      await deps.s3Store.deleteDrawingJson(drawing.s3Key);
      return ok({ deleted: true }, requestId);
    },
  },
  {
    method: "POST",
    path: "/assets",
    auth: "required",
    handler: async ({ auth, event, requestId }) => {
      const input = parseBody(event, assetCreateSchema);
      if (input.size && input.size > MAX_ASSET_BYTES) {
        throw new ApiError(413, "payload_too_large", "Asset payload too large");
      }
      const asset = await deps.assetsRepo.create(auth!.userId, {
        assetId: input.assetId,
        drawingId: input.drawingId ?? null,
        contentType: input.contentType ?? null,
        size: input.size ?? null,
      });
      const uploadUrl = await deps.s3Store.getAssetUploadUrl(
        asset.s3Key,
        asset.contentType ?? undefined,
      );
      return created({ asset, uploadUrl }, requestId);
    },
  },
  {
    method: "GET",
    path: "/assets/:id",
    auth: "required",
    handler: async ({ auth, params, requestId }) => {
      const asset = await deps.assetsRepo.get(auth!.userId, params.id);
      const downloadUrl = await deps.s3Store.getAssetDownloadUrl(asset.s3Key);
      return ok({ asset, downloadUrl }, requestId);
    },
  },
  {
    method: "POST",
    path: "/share",
    auth: "required",
    handler: async ({ auth, event, requestId }) => {
      const input = parseBody(event, shareCreateSchema);
      if (input.targetType === "drawing") {
        await deps.drawingsRepo.get(auth!.userId, input.targetId);
      }
      if (input.targetType === "folder") {
        await deps.foldersRepo.get(auth!.userId, input.targetId);
      }
      if (input.targetType === "project") {
        await deps.projectsRepo.get(auth!.userId, input.targetId);
      }
      const share = await deps.sharesRepo.create(auth!.userId, input);
      return created({ share }, requestId);
    },
  },
  {
    method: "GET",
    path: "/share/:id",
    auth: "none",
    handler: async ({ params, requestId }) => {
      const share = await deps.sharesRepo.get(params.id);
      if (share.expiresAt && new Date(share.expiresAt) < new Date()) {
        throw new ApiError(410, "share_expired", "Share link has expired");
      }
      if (share.targetType === "drawing") {
        const drawing = await deps.drawingsRepo.get(share.userId, share.targetId);
        const contentString = await deps.s3Store.getDrawingJson(drawing.s3Key);
        let content: unknown = contentString;
        try {
          content = JSON.parse(contentString);
        } catch {
          content = contentString;
        }
        return ok({ share, drawing, content }, requestId);
      }
      if (share.targetType === "folder") {
        const drawings = await deps.drawingsRepo.list(share.userId, {
          folderId: share.targetId,
        });
        return ok({ share, drawings }, requestId);
      }
      if (share.targetType === "project") {
        const drawings = await deps.drawingsRepo.list(share.userId, {
          projectId: share.targetId,
        });
        return ok({ share, drawings }, requestId);
      }
      throw notFound("Share target not found");
    },
  },
  {
    method: "GET",
    path: "/share/:id/drawings/:drawingId",
    auth: "none",
    handler: async ({ params, requestId }) => {
      const share = await deps.sharesRepo.get(params.id);
      if (share.expiresAt && new Date(share.expiresAt) < new Date()) {
        throw new ApiError(410, "share_expired", "Share link has expired");
      }
      const drawing = await deps.drawingsRepo.get(
        share.userId,
        params.drawingId,
      );
      if (share.targetType === "drawing" && drawing.id !== share.targetId) {
        throw notFound("Shared drawing not found");
      }
      if (share.targetType === "folder" && drawing.folderId !== share.targetId) {
        throw notFound("Shared drawing not found");
      }
      if (share.targetType === "project" && drawing.projectId !== share.targetId) {
        throw notFound("Shared drawing not found");
      }
      const contentString = await deps.s3Store.getDrawingJson(drawing.s3Key);
      let content: unknown = contentString;
      try {
        content = JSON.parse(contentString);
      } catch {
        content = contentString;
      }
      return ok({ share, drawing, content }, requestId);
    },
  },
  {
    method: "GET",
    path: "/share/:id/assets/:assetId",
    auth: "none",
    handler: async ({ params, requestId }) => {
      const share = await deps.sharesRepo.get(params.id);
      if (share.expiresAt && new Date(share.expiresAt) < new Date()) {
        throw new ApiError(410, "share_expired", "Share link has expired");
      }
      const asset = await deps.assetsRepo.get(share.userId, params.assetId);
      const drawingId = asset.drawingId ?? null;
      if (!drawingId) {
        throw notFound("Shared asset not found");
      }
      if (share.targetType === "drawing" && drawingId !== share.targetId) {
        throw notFound("Shared asset not found");
      }
      if (share.targetType === "folder" || share.targetType === "project") {
        const drawing = await deps.drawingsRepo.get(share.userId, drawingId);
        if (
          (share.targetType === "folder" &&
            drawing.folderId !== share.targetId) ||
          (share.targetType === "project" &&
            drawing.projectId !== share.targetId)
        ) {
          throw notFound("Shared asset not found");
        }
      }
      const downloadUrl = await deps.s3Store.getAssetDownloadUrl(asset.s3Key);
      return ok({ asset, downloadUrl }, requestId);
    },
  },
  {
    method: "DELETE",
    path: "/share/:id",
    auth: "required",
    handler: async ({ auth, params, requestId }) => {
      const share = await deps.sharesRepo.get(params.id);
      ensureOwner(auth, share.userId);
      await deps.sharesRepo.delete(share);
      return ok({ deleted: true }, requestId);
    },
  },
];

export const createApp = (deps: Dependencies) => {
  const routes = createRoutes(deps);

  const handleRequest = async (
    event: APIGatewayProxyEventV2,
  ): Promise<APIGatewayProxyResultV2> => {
    const method = event.requestContext.http.method.toUpperCase();
    if (method === "OPTIONS") {
      return {
        statusCode: 204,
        headers: {
          "content-type": "application/json",
        },
      };
    }

    const requestId =
      event.requestContext.requestId || "unknown";

    const normalizedPath = stripBasePath(normalizePath(event.rawPath));

    try {
      for (const route of routes) {
        if (route.method !== method) {
          continue;
        }
        const match = matchPath(route.path, normalizedPath);
        if (!match) {
          continue;
        }
        let auth: AuthResult | null = null;
        if (route.auth === "required") {
          auth = await requireAuth(event);
        } else if (route.auth === "optional") {
          auth = await authenticate(event);
        }
        return await route.handler({
          event,
          params: match.params,
          requestId,
          auth,
        });
      }

      return errorResponse(notFound("Route not found"), requestId);
    } catch (error) {
      if (error instanceof ApiError) {
        return errorResponse(error, requestId);
      }
      const fallback = serverError();
      return errorResponse(fallback, requestId);
    }
  };

  return { handleRequest };
};

export const buildDefaultDependencies = (): Dependencies => {
  const config = loadConfig();
  return {
    projectsRepo: new ProjectsRepo(config),
    foldersRepo: new FoldersRepo(config),
    drawingsRepo: new DrawingsRepo(config),
    assetsRepo: new AssetsRepo(config),
    sharesRepo: new SharesRepo(config),
    tagsRepo: new TagsRepo(config),
    trashRepo: new TrashRepo(config),
    s3Store: new S3Store(config),
    trashRetentionDays: config.trashRetentionDays,
  };
};
