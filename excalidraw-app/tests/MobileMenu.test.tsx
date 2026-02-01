import { UI } from "@excalidraw/excalidraw/tests/helpers/ui";
import {
  mockBoundingClientRect,
  render,
  restoreOriginalGetBoundingClientRect,
} from "@excalidraw/excalidraw/tests/test-utils";
import { vi } from "vitest";

vi.mock("../auth/useAuth", () => ({
  useAuth: () => ({
    state: {
      status: "authenticated",
      user: { id: "user-1" },
      isHandlingCallback: false,
    },
    login: vi.fn(),
    logout: vi.fn(),
  }),
}));

vi.mock("../state/workspace", () => ({
  useWorkspace: () => ({
    state: {
      projects: [],
      folders: [],
      drawings: [],
      trash: [],
      activeProjectId: null,
      activeFolderId: null,
      activeDrawingId: null,
      status: "ready",
      error: undefined,
      trashStatus: "idle",
      trashError: undefined,
    },
    refresh: vi.fn(),
    ensureDefaults: vi.fn(),
    setActiveDrawing: vi.fn(),
    setActiveProject: vi.fn(),
    setActiveFolder: vi.fn(),
    createProject: vi.fn(),
    renameProject: vi.fn(),
    deleteProject: vi.fn(),
    createFolder: vi.fn(),
    renameFolder: vi.fn(),
    deleteFolder: vi.fn(),
    createDrawing: vi.fn(),
    renameDrawing: vi.fn(),
    updateDrawingTags: vi.fn(),
    deleteDrawing: vi.fn(),
    loadTrash: vi.fn(),
    restoreDrawing: vi.fn(),
    purgeDrawing: vi.fn(),
  }),
}));

import ExcalidrawApp from "../App";

describe("Test MobileMenu", () => {
  const { h } = window;
  const dimensions = { height: 400, width: 800 };

  beforeAll(() => {
    mockBoundingClientRect(dimensions);
  });

  beforeEach(async () => {
    await render(<ExcalidrawApp />);
    h.app.refreshEditorInterface();
  });

  afterAll(() => {
    restoreOriginalGetBoundingClientRect();
  });

  it("should set editor interface correctly", () => {
    expect(h.app.editorInterface.formFactor).toBe("phone");
  });

  it("should initialize with welcome screen and hide once user interacts", async () => {
    expect(document.querySelector(".welcome-screen-center")).toMatchSnapshot();
    UI.clickTool("rectangle");
    expect(document.querySelector(".welcome-screen-center")).toBeNull();
  });
});
