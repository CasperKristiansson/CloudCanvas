import { defaultLang } from "@excalidraw/excalidraw/i18n";
import { UI } from "@excalidraw/excalidraw/tests/helpers/ui";
import {
  screen,
  fireEvent,
  waitFor,
  render,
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

describe("Test LanguageList", () => {
  it("rerenders UI on language change", async () => {
    await render(<ExcalidrawApp />);

    // select rectangle tool to show properties menu
    UI.clickTool("rectangle");
    // english lang should display `thin` label
    expect(screen.queryByTitle(/thin/i)).not.toBeNull();
    fireEvent.click(document.querySelector(".dropdown-menu-button")!);

    fireEvent.change(document.querySelector(".dropdown-select__language")!, {
      target: { value: "de-DE" },
    });
    // switching to german, `thin` label should no longer exist
    await waitFor(() => expect(screen.queryByTitle(/thin/i)).toBeNull());
    // reset language
    fireEvent.change(document.querySelector(".dropdown-select__language")!, {
      target: { value: defaultLang.code },
    });
    // switching back to English
    await waitFor(() => expect(screen.queryByTitle(/thin/i)).not.toBeNull());
  });
});
