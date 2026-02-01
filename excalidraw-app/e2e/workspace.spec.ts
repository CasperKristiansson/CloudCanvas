import { test, expect } from "@playwright/test";

type Project = {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
};

type Folder = {
  id: string;
  name: string;
  projectId: string;
  parentId?: string | null;
  path: string;
  depth: number;
  createdAt: string;
  updatedAt: string;
};

type Drawing = {
  id: string;
  title: string;
  projectId: string;
  folderId?: string | null;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  version: number;
  s3Key: string;
  trashedAt?: string | null;
};

type Share = {
  id: string;
  targetType: "drawing" | "folder" | "project";
  targetId: string;
  userId: string;
  permissions: "READ";
  createdAt: string;
  expiresAt?: string | null;
};

type Store = {
  projects: Project[];
  folders: Folder[];
  drawings: Drawing[];
  contents: Map<string, unknown>;
  shares: Map<string, Share>;
  lastSavedContent?: unknown;
  lastShareId?: string;
};

const nowIso = () => new Date().toISOString();

const installCloudApiMock = async (store: Store, routeHandler: any) => {
  const ok = (status: number, data: Record<string, unknown> | null) =>
    routeHandler.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, data }),
    });

  const noContent = () => routeHandler.fulfill({ status: 204 });

  const error = (status: number, message: string) =>
    routeHandler.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify({
        ok: false,
        error: { code: "error", message },
      }),
    });

  const request = routeHandler.request();
  const url = new URL(request.url());
  const method = request.method();
  const path = url.pathname.startsWith("/api")
    ? url.pathname.slice(4)
    : url.pathname;

  const readBody = () => {
    const raw = request.postData();
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
  };

  const nextId = (prefix: string, list: { id: string }[]) => {
    const next = list.length + 1;
    return `${prefix}-${next}`;
  };

  if (method === "GET" && path === "/projects") {
    return ok(200, { projects: store.projects });
  }

  if (method === "POST" && path === "/projects") {
    const body = readBody();
    const name = String(body.name || "").trim();
    if (!name) {
      return error(400, "Project name is required");
    }
    const timestamp = nowIso();
    const project: Project = {
      id: nextId("project", store.projects),
      name,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    store.projects.push(project);
    return ok(201, { project });
  }

  if (path.startsWith("/projects/") && method === "PATCH") {
    const projectId = path.split("/")[2];
    const project = store.projects.find((item) => item.id === projectId);
    if (!project) {
      return error(404, "Project not found");
    }
    const body = readBody();
    project.name = String(body.name || project.name).trim();
    project.updatedAt = nowIso();
    return ok(200, { project });
  }

  if (path.startsWith("/projects/") && method === "DELETE") {
    const projectId = path.split("/")[2];
    store.projects = store.projects.filter((item) => item.id !== projectId);
    store.folders = store.folders.filter((item) => item.projectId !== projectId);
    store.drawings = store.drawings.filter(
      (item) => item.projectId !== projectId,
    );
    return noContent();
  }

  if (method === "GET" && path === "/folders") {
    const projectId = url.searchParams.get("projectId");
    const parentIdRaw = url.searchParams.get("parentId");
    const parentId = parentIdRaw === "null" ? null : parentIdRaw;
    const folders = store.folders.filter((folder) => {
      if (projectId && folder.projectId !== projectId) {
        return false;
      }
      if (parentId !== null && parentId !== undefined) {
        return (folder.parentId ?? null) === parentId;
      }
      return true;
    });
    return ok(200, { folders });
  }

  if (method === "POST" && path === "/folders") {
    const body = readBody();
    const name = String(body.name || "").trim();
    const projectId = String(body.projectId || "").trim();
    const parentId = (body.parentId as string | null | undefined) ?? null;
    if (!name || !projectId) {
      return error(400, "Folder name is required");
    }
    const parent = parentId
      ? store.folders.find((item) => item.id === parentId)
      : null;
    const timestamp = nowIso();
    const folder: Folder = {
      id: nextId("folder", store.folders),
      name,
      projectId,
      parentId,
      path: parent ? `${parent.path}/${parent.id}` : projectId,
      depth: parent ? parent.depth + 1 : 0,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    store.folders.push(folder);
    return ok(201, { folder });
  }

  if (path.startsWith("/folders/") && method === "PATCH") {
    const folderId = path.split("/")[2];
    const folder = store.folders.find((item) => item.id === folderId);
    if (!folder) {
      return error(404, "Folder not found");
    }
    const body = readBody();
    folder.name = String(body.name || folder.name).trim();
    folder.updatedAt = nowIso();
    return ok(200, { folder });
  }

  if (path.startsWith("/folders/") && method === "DELETE") {
    const folderId = path.split("/")[2];
    store.folders = store.folders.filter((item) => item.id !== folderId);
    store.drawings = store.drawings.filter((item) => item.folderId !== folderId);
    return noContent();
  }

  if (method === "GET" && path === "/drawings") {
    const projectId = url.searchParams.get("projectId");
    const folderIdRaw = url.searchParams.get("folderId");
    const folderId = folderIdRaw === "null" ? null : folderIdRaw;
    const tag = url.searchParams.get("tag");
    const query = url.searchParams.get("q")?.toLowerCase();
    const drawings = store.drawings.filter((drawing) => {
      if (drawing.trashedAt) {
        return false;
      }
      if (projectId && drawing.projectId !== projectId) {
        return false;
      }
      if (folderId !== null && folderId !== undefined) {
        return (drawing.folderId ?? null) === folderId;
      }
      if (tag && !drawing.tags.includes(tag)) {
        return false;
      }
      if (query && !drawing.title.toLowerCase().includes(query)) {
        return false;
      }
      return true;
    });
    return ok(200, { drawings });
  }

  if (method === "POST" && path === "/drawings") {
    const body = readBody();
    const title = String(body.title || "").trim();
    const projectId = String(body.projectId || "").trim();
    const folderId = (body.folderId as string | null | undefined) ?? null;
    const tags = (body.tags as string[] | undefined) ?? [];
    if (!title || !projectId) {
      return error(400, "Drawing title is required");
    }
    const timestamp = nowIso();
    const id = nextId("drawing", store.drawings);
    const drawing: Drawing = {
      id,
      title,
      projectId,
      folderId,
      tags,
      createdAt: timestamp,
      updatedAt: timestamp,
      version: 0,
      s3Key: `user-1/${id}/content.json`,
      trashedAt: null,
    };
    store.drawings.push(drawing);
    return ok(201, { drawing });
  }

  if (path.startsWith("/drawings/") && path.endsWith("/content") && method === "PUT") {
    const drawingId = path.split("/")[2];
    const drawing = store.drawings.find((item) => item.id === drawingId);
    if (!drawing) {
      return error(404, "Drawing not found");
    }
    const body = readBody();
    const content = (body.content as unknown) ?? body;
    const version =
      typeof body.version === "number" ? body.version : drawing.version + 1;
    store.contents.set(drawingId, content);
    store.lastSavedContent = content;
    drawing.version = version;
    drawing.updatedAt = nowIso();
    return ok(200, { drawing });
  }

  if (path.startsWith("/drawings/") && path.endsWith("/content") && method === "GET") {
    const drawingId = path.split("/")[2];
    const content = store.contents.get(drawingId) ?? {
      elements: [],
      appState: {},
    };
    return ok(200, { drawingId, content });
  }

  if (path.startsWith("/drawings/") && method === "GET") {
    const drawingId = path.split("/")[2];
    const drawing = store.drawings.find((item) => item.id === drawingId);
    if (!drawing) {
      return error(404, "Drawing not found");
    }
    return ok(200, { drawing });
  }

  if (path.startsWith("/drawings/") && method === "PATCH") {
    const drawingId = path.split("/")[2];
    const drawing = store.drawings.find((item) => item.id === drawingId);
    if (!drawing) {
      return error(404, "Drawing not found");
    }
    const body = readBody();
    if (body.title) {
      drawing.title = String(body.title).trim();
    }
    if (body.projectId) {
      drawing.projectId = String(body.projectId);
    }
    if (body.folderId !== undefined) {
      drawing.folderId = (body.folderId as string | null) ?? null;
    }
    if (body.tags) {
      drawing.tags = body.tags as string[];
    }
    drawing.updatedAt = nowIso();
    return ok(200, { drawing });
  }

  if (path.startsWith("/drawings/") && method === "DELETE") {
    const drawingId = path.split("/")[2];
    const drawing = store.drawings.find((item) => item.id === drawingId);
    if (!drawing) {
      return error(404, "Drawing not found");
    }
    drawing.trashedAt = nowIso();
    drawing.updatedAt = drawing.trashedAt;
    return ok(200, { drawing });
  }

  if (method === "GET" && path === "/trash") {
    const drawings = store.drawings.filter((item) => !!item.trashedAt);
    return ok(200, { drawings });
  }

  if (path.startsWith("/trash/") && path.endsWith("/restore") && method === "POST") {
    const drawingId = path.split("/")[2];
    const drawing = store.drawings.find((item) => item.id === drawingId);
    if (!drawing) {
      return error(404, "Drawing not found");
    }
    drawing.trashedAt = null;
    drawing.updatedAt = nowIso();
    return ok(200, { drawing });
  }

  if (path.startsWith("/trash/") && method === "DELETE") {
    const drawingId = path.split("/")[2];
    store.drawings = store.drawings.filter((item) => item.id !== drawingId);
    store.contents.delete(drawingId);
    return ok(200, { deleted: true });
  }

  if (method === "POST" && path === "/share") {
    const body = readBody();
    const timestamp = nowIso();
    const share: Share = {
      id: nextId("share", Array.from(store.shares.values())),
      targetType: body.targetType as Share["targetType"],
      targetId: String(body.targetId),
      userId: "user-1",
      permissions: "READ",
      createdAt: timestamp,
      expiresAt: null,
    };
    store.shares.set(share.id, share);
    store.lastShareId = share.id;
    return ok(201, { share });
  }

  if (path.startsWith("/share/") && method === "GET") {
    const parts = path.split("/").filter(Boolean);
    const shareId = parts[1];
    const share = store.shares.get(shareId);
    if (!share) {
      return error(404, "Share not found");
    }
    if (parts.length === 2) {
      if (share.targetType === "drawing") {
        const drawing = store.drawings.find(
          (item) => item.id === share.targetId,
        );
        const content = drawing
          ? store.contents.get(drawing.id) ?? { elements: [], appState: {} }
          : undefined;
        return ok(200, { share, drawing, content });
      }
      const drawings = store.drawings.filter(
        (item) => item.projectId === share.targetId,
      );
      return ok(200, { share, drawings });
    }
  }

  return error(404, "Not found");
};

const createStore = (): Store => ({
  projects: [],
  folders: [],
  drawings: [],
  contents: new Map(),
  shares: new Map(),
});

test("login, create, autosave, reload, restore, share", async ({ page, context }) => {
  const store = createStore();
  await context.route("**/api/**", (route) => installCloudApiMock(store, route));

  await page.goto("/");
  await expect(
    page.getByRole("button", { name: "Continue with Google" }),
  ).toBeVisible();

  const tokens = {
    accessToken: "test-token",
    idToken: "test-id",
    refreshToken: "test-refresh",
    expiresAt: Date.now() + 60 * 60 * 1000,
    tokenType: "Bearer",
    scope: "openid",
  };

  await page.evaluate((value) => {
    window.localStorage.setItem("cloudcanvas.auth.tokens", JSON.stringify(value));
  }, tokens);

  await page.reload();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      value: false,
      configurable: true,
    });
    Object.defineProperty(document, "visibilityState", {
      value: "visible",
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.locator('label[title="Workspace"]').click();
  await expect(page.locator(".cloudcanvas-sidebar")).toBeVisible();
  await expect(
    page.locator(".cloudcanvas-sidebar__row--project", {
      hasText: "My Workspace",
    }),
  ).toBeVisible();
  await expect(
    page.locator(".cloudcanvas-sidebar__row--drawing", {
      hasText: "Untitled",
    }),
  ).toBeVisible();

  const createProjectButton = page.getByTestId("workspace-create-project");

  const modalInput = page.locator(".WorkspaceModal__input");
  await createProjectButton.click({ force: true });
  try {
    await modalInput.waitFor({ state: "visible", timeout: 2000 });
  } catch {
    await createProjectButton.dispatchEvent("click");
    await modalInput.waitFor({ state: "visible" });
  }
  await modalInput.fill("Product");
  await page
    .locator(".WorkspaceModal")
    .getByRole("button", { name: "Create" })
    .click();
  await expect(
    page.locator(".cloudcanvas-sidebar__row--project", {
      hasText: "Product",
    }),
  ).toBeVisible();

  const productRow = page.locator(".cloudcanvas-sidebar__row--project", {
    hasText: "Product",
  });
  await productRow
    .locator(".cloudcanvas-sidebar__row-actions button")
    .nth(1)
    .click({ force: true });
  await page.locator(".WorkspaceModal__input").fill("Roadmap");
  await page
    .locator(".WorkspaceModal")
    .getByRole("button", { name: "Create" })
    .click();
  await expect(
    page.locator(".cloudcanvas-sidebar__row--drawing", {
      hasText: "Roadmap",
    }),
  ).toBeVisible();
  const roadmapRow = page.locator(".cloudcanvas-sidebar__row--drawing", {
    hasText: "Roadmap",
  });
  await roadmapRow.click();
  await expect(roadmapRow).toHaveClass(/is-active/);

  await page.getByTestId("toolbar-rectangle").check({ force: true });
  const canvas = page.locator(".excalidraw__canvas.interactive");
  const box = await canvas.boundingBox();
  if (!box) {
    throw new Error("Canvas not found");
  }
  const startX = box.x + 360;
  const startY = box.y + 160;
  const endX = startX + 180;
  const endY = startY + 140;
  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(endX, endY);
  await page.mouse.up();

  await page.waitForResponse((response) => {
    return (
      response.request().method() === "PUT" &&
      response.url().includes("/drawings/") &&
      response.url().endsWith("/content")
    );
  });

  await expect
    .poll(
      () => (store.lastSavedContent as any)?.elements?.length || 0,
      { timeout: 15000 },
    )
    .toBeGreaterThan(0);

  const drawingRow = page.locator(".cloudcanvas-sidebar__row--drawing", {
    hasText: "Roadmap",
  });
  await drawingRow
    .locator(".cloudcanvas-sidebar__action")
    .nth(1)
    .dispatchEvent("click");
  await page
    .locator(".WorkspaceModal")
    .getByRole("button", { name: "Delete" })
    .click();

  await page.getByRole("button", { name: "Trash" }).click();
  const trashRow = page.locator(".cloudcanvas-sidebar__row--trash", {
    hasText: "Roadmap",
  });
  await expect(trashRow).toBeVisible();
  await trashRow
    .locator(".cloudcanvas-sidebar__action")
    .first()
    .dispatchEvent("click");

  await page.getByRole("button", { name: "Workspace" }).click();
  await expect(
    page.locator(".cloudcanvas-sidebar__row--drawing", {
      hasText: "Roadmap",
    }),
  ).toBeVisible();

  await page.getByTestId("main-menu-trigger").click();
  await page.getByRole("button", { name: /share/i }).click();
  await page.getByRole("button", { name: /share drawing/i }).click();

  const shareDialog = page.locator(".ShareableLinkDialog");
  await expect(shareDialog).toBeVisible();
  const shareLink = await shareDialog.locator("input").inputValue();

  const sharePage = await context.newPage();
  await sharePage.goto(shareLink);
  await expect(sharePage.getByTestId("share-view")).toBeVisible();
  await expect(sharePage.getByText("Read-only")).toBeVisible();
});
