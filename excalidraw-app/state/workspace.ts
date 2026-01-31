import { atom, useAtom } from "../app-jotai";
import { cloudApi, type Drawing, type Folder, type Project } from "../data/cloudApi";

export type WorkspaceState = {
  projects: Project[];
  folders: Folder[];
  drawings: Drawing[];
  trash: Drawing[];
  activeProjectId?: string | null;
  activeFolderId?: string | null;
  activeDrawingId?: string | null;
  status: "idle" | "loading" | "ready" | "error";
  error?: string;
  trashStatus: "idle" | "loading" | "ready" | "error";
  trashError?: string;
};

const initialState: WorkspaceState = {
  projects: [],
  folders: [],
  drawings: [],
  trash: [],
  activeProjectId: null,
  activeFolderId: null,
  activeDrawingId: null,
  status: "idle",
  trashStatus: "idle",
};

export const workspaceAtom = atom<WorkspaceState>(initialState);

const sortByName = <T extends { name?: string; title?: string }>(items: T[]) =>
  [...items].sort((a, b) =>
    (a.name || a.title || "").localeCompare(b.name || b.title || ""),
  );

export const useWorkspace = () => {
  const [state, setState] = useAtom(workspaceAtom);

  const setActiveDrawing = (drawingId: string | null) => {
    const drawing = state.drawings.find((item) => item.id === drawingId);
    setState((prev) => ({
      ...prev,
      activeDrawingId: drawingId,
      activeProjectId: drawing?.projectId ?? prev.activeProjectId,
      activeFolderId: drawing?.folderId ?? null,
    }));
  };

  const setActiveProject = (projectId: string | null) => {
    const drawing = state.drawings.find((item) => item.projectId === projectId);
    setState((prev) => ({
      ...prev,
      activeProjectId: projectId,
      activeDrawingId: drawing?.id ?? prev.activeDrawingId,
      activeFolderId: drawing?.folderId ?? null,
    }));
  };

  const setActiveFolder = (folderId: string | null) => {
    const drawing = state.drawings.find((item) => item.folderId === folderId);
    setState((prev) => ({
      ...prev,
      activeFolderId: folderId,
      activeDrawingId: drawing?.id ?? prev.activeDrawingId,
    }));
  };

  const refresh = async () => {
    setState((prev) => ({ ...prev, status: "loading", error: undefined }));
    try {
      const { projects } = await cloudApi.getProjects();
      const sortedProjects = sortByName(projects);

      const [foldersResponse, drawingsResponse] = await Promise.all([
        cloudApi.getFolders({}),
        cloudApi.getDrawings({}),
      ]);

      const sortedFolders = sortByName(foldersResponse.folders);
      const sortedDrawings = sortByName(drawingsResponse.drawings);
      const primaryDrawing = sortedDrawings[0];

      setState((prev) => ({
        ...prev,
        projects: sortedProjects,
        folders: sortedFolders,
        drawings: sortedDrawings,
        activeProjectId:
          primaryDrawing?.projectId ?? prev.activeProjectId ?? null,
        activeDrawingId: primaryDrawing?.id ?? prev.activeDrawingId ?? null,
        activeFolderId: primaryDrawing?.folderId ?? null,
        status: "ready",
      }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        status: "error",
        error: (error as Error).message,
      }));
    }
  };

  const ensureDefaults = async () => {
    setState((prev) => ({ ...prev, status: "loading", error: undefined }));
    try {
      let { projects } = await cloudApi.getProjects();
      let project = projects[0];
      if (!project) {
        const created = await cloudApi.createProject("My Workspace");
        project = created.project;
        projects = [project];
      }

      const [foldersResponse, drawingsResponse] = await Promise.all([
        cloudApi.getFolders({}),
        cloudApi.getDrawings({}),
      ]);
      let drawings = drawingsResponse.drawings;
      if (drawings.length === 0) {
        const created = await cloudApi.createDrawing({
          title: "Untitled",
          projectId: project.id,
        });
        drawings = [created.drawing];
      }
      const sortedDrawings = sortByName(drawings);
      const primaryDrawing = sortedDrawings[0];

      setState({
        projects: sortByName(projects),
        folders: sortByName(foldersResponse.folders),
        drawings: sortedDrawings,
        activeProjectId: primaryDrawing?.projectId ?? project.id,
        activeFolderId: primaryDrawing?.folderId ?? null,
        activeDrawingId: primaryDrawing?.id ?? null,
        status: "ready",
        trash: [],
        trashStatus: "idle",
      });
    } catch (error) {
      setState((prev) => ({
        ...prev,
        status: "error",
        error: (error as Error).message,
      }));
    }
  };

  const createProject = async (name: string) => {
    const { project } = await cloudApi.createProject(name);
    setState((prev) => ({
      ...prev,
      projects: sortByName([...prev.projects, project]),
      activeProjectId: project.id,
      activeFolderId: null,
    }));
    return project;
  };

  const renameProject = async (id: string, name: string) => {
    const { project } = await cloudApi.updateProject(id, name);
    setState((prev) => ({
      ...prev,
      projects: sortByName(
        prev.projects.map((item) => (item.id === id ? project : item)),
      ),
    }));
    return project;
  };

  const deleteProject = async (id: string) => {
    await cloudApi.deleteProject(id);
    setState((prev) => {
      const nextProjects = prev.projects.filter((item) => item.id !== id);
      const nextActive = nextProjects[0]?.id ?? null;
      const remainingFolders = prev.folders.filter(
        (folderItem) => folderItem.projectId !== id,
      );
      const remainingDrawings = prev.drawings.filter(
        (drawing) => drawing.projectId !== id,
      );
      const nextDrawing = remainingDrawings[0];
      return {
        ...prev,
        projects: nextProjects,
        folders: remainingFolders,
        drawings: remainingDrawings,
        activeProjectId: nextActive,
        activeFolderId: nextDrawing?.folderId ?? null,
        activeDrawingId: nextDrawing?.id ?? null,
      };
    });
  };

  const createFolder = async (input: {
    name: string;
    projectId: string;
    parentId?: string | null;
  }) => {
    const { folder } = await cloudApi.createFolder(input);
    setState((prev) => ({
      ...prev,
      folders: sortByName([...prev.folders, folder]),
    }));
    return folder;
  };

  const renameFolder = async (id: string, name: string) => {
    const { folder } = await cloudApi.updateFolder(id, name);
    setState((prev) => ({
      ...prev,
      folders: sortByName(
        prev.folders.map((item) => (item.id === id ? folder : item)),
      ),
    }));
    return folder;
  };

  const deleteFolder = async (id: string) => {
    await cloudApi.deleteFolder(id);
    setState((prev) => ({
      ...prev,
      folders: prev.folders.filter((item) => item.id !== id),
      drawings: prev.drawings.filter((drawing) => drawing.folderId !== id),
    }));
  };

  const createDrawing = async (input: {
    title: string;
    projectId: string;
    folderId?: string | null;
  }) => {
    const { drawing } = await cloudApi.createDrawing(input);
    setState((prev) => ({
      ...prev,
      drawings: sortByName([...prev.drawings, drawing]),
      activeDrawingId: drawing.id,
      activeProjectId: drawing.projectId,
      activeFolderId: drawing.folderId ?? null,
    }));
    return drawing;
  };

  const renameDrawing = async (id: string, title: string) => {
    const { drawing } = await cloudApi.updateDrawing(id, { title });
    setState((prev) => ({
      ...prev,
      drawings: sortByName(
        prev.drawings.map((item) => (item.id === id ? drawing : item)),
      ),
    }));
    return drawing;
  };

  const updateDrawingTags = async (id: string, tags: string[]) => {
    const { drawing } = await cloudApi.updateDrawing(id, { tags });
    setState((prev) => ({
      ...prev,
      drawings: sortByName(
        prev.drawings.map((item) => (item.id === id ? drawing : item)),
      ),
    }));
    return drawing;
  };

  const deleteDrawing = async (id: string) => {
    const { drawing } = await cloudApi.deleteDrawing(id);
    setState((prev) => ({
      ...prev,
      drawings: prev.drawings.filter((item) => item.id !== id),
      trash:
        prev.trashStatus === "ready"
          ? sortByName([...prev.trash, drawing])
          : prev.trash,
      activeDrawingId: (() => {
        if (prev.activeDrawingId !== id) {
          return prev.activeDrawingId;
        }
        const nextDrawing = prev.drawings.filter((item) => item.id !== id)[0];
        return nextDrawing?.id ?? null;
      })(),
      activeProjectId: (() => {
        if (prev.activeDrawingId !== id) {
          return prev.activeProjectId;
        }
        const nextDrawing = prev.drawings.filter((item) => item.id !== id)[0];
        return nextDrawing?.projectId ?? prev.activeProjectId ?? null;
      })(),
      activeFolderId: (() => {
        if (prev.activeDrawingId !== id) {
          return prev.activeFolderId ?? null;
        }
        const nextDrawing = prev.drawings.filter((item) => item.id !== id)[0];
        return nextDrawing?.folderId ?? null;
      })(),
    }));
    return drawing;
  };

  const loadTrash = async () => {
    setState((prev) => ({
      ...prev,
      trashStatus: "loading",
      trashError: undefined,
    }));
    try {
      const { drawings } = await cloudApi.getTrash();
      setState((prev) => ({
        ...prev,
        trash: sortByName(drawings),
        trashStatus: "ready",
      }));
    } catch (error) {
      setState((prev) => ({
        ...prev,
        trashStatus: "error",
        trashError: (error as Error).message,
      }));
    }
  };

  const restoreDrawing = async (id: string) => {
    const { drawing } = await cloudApi.restoreTrash(id);
    setState((prev) => ({
      ...prev,
      drawings: sortByName([
        ...prev.drawings.filter((item) => item.id !== id),
        drawing,
      ]),
      trash: prev.trash.filter((item) => item.id !== id),
    }));
    return drawing;
  };

  const purgeDrawing = async (id: string) => {
    await cloudApi.deleteTrash(id);
    setState((prev) => ({
      ...prev,
      trash: prev.trash.filter((item) => item.id !== id),
    }));
  };

  return {
    state,
    refresh,
    ensureDefaults,
    setActiveDrawing,
    setActiveProject,
    setActiveFolder,
    createProject,
    renameProject,
    deleteProject,
    createFolder,
    renameFolder,
    deleteFolder,
    createDrawing,
    renameDrawing,
    updateDrawingTags,
    deleteDrawing,
    loadTrash,
    restoreDrawing,
    purgeDrawing,
  };
};
