import { useEffect, useRef } from "react";

import { atom, useAtom } from "../app-jotai";
import { cloudApi, type Drawing, type Project } from "../data/cloudApi";

export type WorkspaceState = {
  projects: Project[];
  drawings: Drawing[];
  trash: Drawing[];
  activeProjectId?: string | null;
  activeDrawingId?: string | null;
  status: "idle" | "loading" | "ready" | "error";
  error?: string;
  trashStatus: "idle" | "loading" | "ready" | "error";
  trashError?: string;
};

const initialState: WorkspaceState = {
  projects: [],
  drawings: [],
  trash: [],
  activeProjectId: null,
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
  const openTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );

  useEffect(() => {
    return () => {
      openTimersRef.current.forEach((timer) => clearTimeout(timer));
      openTimersRef.current.clear();
    };
  }, []);

  const markDrawingOpened = (drawingId: string) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      drawings: prev.drawings.map((item) =>
        item.id === drawingId ? { ...item, lastOpenedAt: now } : item,
      ),
    }));

    const existingTimer = openTimersRef.current.get(drawingId);
    if (existingTimer) {
      clearTimeout(existingTimer);
    }
    const timer = setTimeout(async () => {
      openTimersRef.current.delete(drawingId);
      try {
        const { drawing } = await cloudApi.updateDrawing(drawingId, {
          lastOpenedAt: now,
        });
        setState((prev) => ({
          ...prev,
          drawings: prev.drawings.map((item) =>
            item.id === drawingId ? drawing : item,
          ),
        }));
      } catch {
        // no-op: recents are best-effort
      }
    }, 800);
    openTimersRef.current.set(drawingId, timer);
  };

  const toggleFavoriteDrawing = async (drawingId: string) => {
    const current = state.drawings.find((item) => item.id === drawingId);
    if (!current) {
      return null;
    }
    const nextValue = !(current.isFavorite ?? false);
    setState((prev) => ({
      ...prev,
      drawings: prev.drawings.map((item) =>
        item.id === drawingId ? { ...item, isFavorite: nextValue } : item,
      ),
    }));
    try {
      const { drawing } = await cloudApi.updateDrawing(drawingId, {
        isFavorite: nextValue,
      });
      setState((prev) => ({
        ...prev,
        drawings: prev.drawings.map((item) =>
          item.id === drawingId ? drawing : item,
        ),
      }));
      return drawing;
    } catch (error) {
      setState((prev) => ({
        ...prev,
        drawings: prev.drawings.map((item) =>
          item.id === drawingId ? { ...item, isFavorite: current.isFavorite } : item,
        ),
      }));
      throw error;
    }
  };

  const setActiveDrawing = (drawingId: string | null) => {
    const drawing = state.drawings.find((item) => item.id === drawingId);
    setState((prev) => ({
      ...prev,
      activeDrawingId: drawingId,
      activeProjectId: drawing?.projectId ?? prev.activeProjectId,
    }));
    if (drawingId) {
      markDrawingOpened(drawingId);
    }
  };

  const setActiveProject = (projectId: string | null) => {
    const drawing = state.drawings.find((item) => item.projectId === projectId);
    setState((prev) => ({
      ...prev,
      activeProjectId: projectId,
      activeDrawingId: drawing?.id ?? prev.activeDrawingId,
    }));
    if (drawing?.id) {
      markDrawingOpened(drawing.id);
    }
  };

  const refresh = async () => {
    setState((prev) => ({ ...prev, status: "loading", error: undefined }));
    try {
      const { projects } = await cloudApi.getProjects();
      const sortedProjects = sortByName(projects);

      const drawingsResponse = await cloudApi.getDrawings({});
      const sortedDrawings = sortByName(drawingsResponse.drawings);
      const primaryDrawing = sortedDrawings[0];

      setState((prev) => ({
        ...prev,
        projects: sortedProjects,
        drawings: sortedDrawings,
        activeProjectId:
          primaryDrawing?.projectId ?? prev.activeProjectId ?? null,
        activeDrawingId: primaryDrawing?.id ?? prev.activeDrawingId ?? null,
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

      const drawingsResponse = await cloudApi.getDrawings({});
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
        drawings: sortedDrawings,
        activeProjectId: primaryDrawing?.projectId ?? project.id,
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
      const remainingDrawings = prev.drawings.filter(
        (drawing) => drawing.projectId !== id,
      );
      const nextDrawing = remainingDrawings[0];
      return {
        ...prev,
        projects: nextProjects,
        drawings: remainingDrawings,
        activeProjectId: nextActive,
        activeDrawingId: nextDrawing?.id ?? null,
      };
    });
  };

  const createDrawing = async (input: { title: string; projectId: string }) => {
    const { drawing } = await cloudApi.createDrawing(input);
    setState((prev) => ({
      ...prev,
      drawings: sortByName([...prev.drawings, drawing]),
      activeDrawingId: drawing.id,
      activeProjectId: drawing.projectId,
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

  const updateDrawingLastOpenedAt = async (id: string, lastOpenedAt: string) => {
    const { drawing } = await cloudApi.updateDrawing(id, { lastOpenedAt });
    setState((prev) => ({
      ...prev,
      drawings: prev.drawings.map((item) => (item.id === id ? drawing : item)),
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
    createProject,
    renameProject,
    deleteProject,
    createDrawing,
    renameDrawing,
    updateDrawingTags,
    toggleFavoriteDrawing,
    markDrawingOpened,
    updateDrawingLastOpenedAt,
    deleteDrawing,
    loadTrash,
    restoreDrawing,
    purgeDrawing,
  };
};
