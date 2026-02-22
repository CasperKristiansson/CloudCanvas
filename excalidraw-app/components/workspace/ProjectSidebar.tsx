import React, { useEffect, useMemo, useState } from "react";

import {
  PlusIcon,
  DotsIcon,
  TrashIcon,
  historyIcon,
  gridIcon,
  PinIcon,
} from "@excalidraw/excalidraw/components/icons";
import { Sidebar } from "@excalidraw/excalidraw";

import { useWorkspace } from "../../state/workspace";
import { WorkspaceModal } from "./WorkspaceModal";
import "./ProjectSidebar.scss";

const ThinFileIcon = (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M14 2H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" />
    <path d="M14 2v6h6" />
    <path d="M9 13h6" />
    <path d="M9 17h6" />
  </svg>
);

const HistoryIcon = historyIcon;
const ProjectIcon = gridIcon;

export const CLOUDCANVAS_SIDEBAR_NAME = "cloudcanvas";

type ModalState =
  | { type: "createProject" }
  | { type: "renameProject"; id: string; name: string }
  | { type: "deleteProject"; id: string; name: string }
  | { type: "createDrawing"; projectId: string }
  | { type: "renameDrawing"; id: string; title: string }
  | { type: "deleteDrawing"; id: string; title: string }
  | { type: "purgeDrawing"; id: string; title: string }
  | null;

type ProjectSidebarProps = {
  onImportDrawing: () => void;
  onToast?: (
    message: string,
    options?: { duration?: number; closable?: boolean },
  ) => void;
  docked: boolean;
  onDock: (docked: boolean) => void;
};

export const ProjectSidebar: React.FC<ProjectSidebarProps> = ({
  onImportDrawing,
  onToast,
  docked,
  onDock,
}) => {
  const workspace = useWorkspace();
  const { state } = workspace;
  const [modal, setModal] = useState<ModalState>(null);
  const [view, setView] = useState<"workspace" | "trash">("workspace");

  const drawingsByProject = useMemo(() => {
    const map = new Map<string, typeof state.drawings>();
    state.drawings.forEach((drawing) => {
      const list = map.get(drawing.projectId) ?? [];
      list.push(drawing);
      map.set(drawing.projectId, list);
    });
    return map;
  }, [state.drawings]);

  const projectNameById = useMemo(() => {
    return state.projects.reduce(
      (acc, project) => {
        acc[project.id] = project.name;
        return acc;
      },
      {} as Record<string, string>,
    );
  }, [state.projects]);

  const favoriteDrawings = useMemo(() => {
    return state.drawings
      .filter((drawing) => drawing.isFavorite)
      .sort((a, b) => a.title.localeCompare(b.title));
  }, [state.drawings]);

  const recentDrawings = useMemo(() => {
    return [...state.drawings]
      .sort((a, b) => {
        const aTime = Date.parse(a.lastOpenedAt || a.updatedAt || "") || 0;
        const bTime = Date.parse(b.lastOpenedAt || b.updatedAt || "") || 0;
        return bTime - aTime;
      })
      .slice(0, 8);
  }, [state.drawings]);

  useEffect(() => {
    if (view !== "trash") {
      return;
    }
    if (state.trashStatus === "idle") {
      void workspace.loadTrash();
    }
  }, [view, state.trashStatus, workspace]);

  const formatDate = (value?: string | null) => {
    if (!value) {
      return "";
    }
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      return "";
    }
    return parsed.toLocaleDateString();
  };

  const formatDateTime = (value?: string | null) => {
    if (!value) {
      return "";
    }
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      return "";
    }
    return parsed.toLocaleString();
  };

  const renderDrawingRow = (
    drawing: (typeof state.drawings)[number],
    options?: {
      showProjectName?: boolean;
      recentLabel?: boolean;
    },
  ) => {
    const openedAt = drawing.lastOpenedAt || drawing.updatedAt;
    const projectName = projectNameById[drawing.projectId];

    return (
      <div
        key={drawing.id}
        className={`cloudcanvas-sidebar__row cloudcanvas-sidebar__row--drawing ${
          drawing.id === state.activeDrawingId ? "is-active" : ""
        }`}
        onClick={() => workspace.setActiveDrawing(drawing.id)}
      >
        <span className="cloudcanvas-sidebar__icon">{ThinFileIcon}</span>
        <div className="cloudcanvas-sidebar__label-group">
          <span className="cloudcanvas-sidebar__label">{drawing.title}</span>
          {(options?.showProjectName || options?.recentLabel) && (
            <span className="cloudcanvas-sidebar__meta">
              {options.showProjectName && projectName ? `${projectName}` : ""}
              {options.showProjectName && options.recentLabel ? " · " : ""}
              {options.recentLabel ? `Opened ${formatDateTime(openedAt)}` : ""}
            </span>
          )}
        </div>
        <button
          className={`cloudcanvas-sidebar__action cloudcanvas-sidebar__action--pin ${
            drawing.isFavorite ? "is-active" : ""
          }`}
          type="button"
          aria-label={drawing.isFavorite ? "Unpin favorite" : "Pin favorite"}
          onClick={(event) => {
            event.stopPropagation();
            void workspace.toggleFavoriteDrawing(drawing.id);
          }}
        >
          {PinIcon}
        </button>
        <button
          className="cloudcanvas-sidebar__action"
          type="button"
          aria-label="Rename drawing"
          onClick={(event) => {
            event.stopPropagation();
            setModal({
              type: "renameDrawing",
              id: drawing.id,
              title: drawing.title,
            });
          }}
        >
          {DotsIcon}
        </button>
        <button
          className="cloudcanvas-sidebar__action"
          type="button"
          aria-label="Delete drawing"
          onClick={(event) => {
            event.stopPropagation();
            setModal({
              type: "deleteDrawing",
              id: drawing.id,
              title: drawing.title,
            });
          }}
        >
          {TrashIcon}
        </button>
      </div>
    );
  };

  const renderDrawings = (projectId: string) => {
    const drawings = drawingsByProject.get(projectId) ?? [];
    return drawings.map((drawing) => renderDrawingRow(drawing));
  };

  const renderTrashList = () => {
    if (state.trashStatus === "loading") {
      return <div className="cloudcanvas-sidebar__row">Loading trash...</div>;
    }
    if (state.trashStatus === "error") {
      return <div className="cloudcanvas-sidebar__row">Failed to load trash.</div>;
    }
    if (state.trash.length === 0) {
      return <div className="cloudcanvas-sidebar__row">Trash is empty.</div>;
    }
    return state.trash.map((drawing) => (
      <div
        key={drawing.id}
        className="cloudcanvas-sidebar__row cloudcanvas-sidebar__row--trash"
      >
        <span className="cloudcanvas-sidebar__icon">{ThinFileIcon}</span>
        <div className="cloudcanvas-sidebar__label-group">
          <span className="cloudcanvas-sidebar__label">{drawing.title}</span>
          <span className="cloudcanvas-sidebar__meta">
            Trashed {formatDate(drawing.trashedAt || drawing.updatedAt)}
          </span>
        </div>
        <button
          className="cloudcanvas-sidebar__action"
          type="button"
          aria-label="Restore drawing"
          onClick={() => void workspace.restoreDrawing(drawing.id)}
        >
          {HistoryIcon}
        </button>
        <button
          className="cloudcanvas-sidebar__action"
          type="button"
          aria-label="Delete drawing permanently"
          onClick={() =>
            setModal({
              type: "purgeDrawing",
              id: drawing.id,
              title: drawing.title,
            })
          }
        >
          {TrashIcon}
        </button>
      </div>
    ));
  };

  const getDefaultProjectId = () =>
    state.activeProjectId || state.projects[0]?.id || null;

  const handleCreateDrawing = () => {
    const projectId = getDefaultProjectId();
    if (!projectId) {
      setModal({ type: "createProject" });
      return;
    }
    setModal({ type: "createDrawing", projectId });
  };

  return (
    <Sidebar
      name={CLOUDCANVAS_SIDEBAR_NAME}
      side="left"
      className="cloudcanvas-sidebar cloudcanvas-sidebar--left"
      docked={docked}
      onDock={onDock}
    >
      <div className="cloudcanvas-sidebar__content">
        <Sidebar.Header className="cloudcanvas-sidebar__header">
          <div>
            <span className="cloudcanvas-sidebar__eyebrow">Workspace</span>
            <h3>Projects</h3>
          </div>
        </Sidebar.Header>

        <div className="cloudcanvas-sidebar__actions">
          <button
            type="button"
            className="cloudcanvas-sidebar__button cloudcanvas-sidebar__button--primary"
            data-testid="workspace-create-drawing"
            onClick={handleCreateDrawing}
          >
            <span className="cloudcanvas-sidebar__button-icon">{PlusIcon}</span>
            New file
          </button>
          <button
            type="button"
            className="cloudcanvas-sidebar__button cloudcanvas-sidebar__button--secondary"
            onClick={onImportDrawing}
          >
            Import
          </button>
          <button
            type="button"
            className="cloudcanvas-sidebar__button cloudcanvas-sidebar__button--ghost"
            data-testid="workspace-create-project"
            onClick={() => setModal({ type: "createProject" })}
          >
            New project
          </button>
        </div>

        <div className="cloudcanvas-sidebar__tabs">
          <button
            type="button"
            className={`cloudcanvas-sidebar__tab ${
              view === "workspace" ? "is-active" : ""
            }`}
            onClick={() => setView("workspace")}
          >
            Workspace
          </button>
          <button
            type="button"
            className={`cloudcanvas-sidebar__tab ${
              view === "trash" ? "is-active" : ""
            }`}
            onClick={() => setView("trash")}
          >
            {TrashIcon}
            Trash
          </button>
        </div>

        <div className="cloudcanvas-sidebar__list">
          {view === "trash" && renderTrashList()}
          {view === "workspace" && (
            <>
              {favoriteDrawings.length > 0 && (
                <section className="cloudcanvas-sidebar__section">
                  <div className="cloudcanvas-sidebar__section-title">Favorites</div>
                  <div className="cloudcanvas-sidebar__tree">
                    {favoriteDrawings.map((drawing) =>
                      renderDrawingRow(drawing, { showProjectName: true }),
                    )}
                  </div>
                </section>
              )}

              {recentDrawings.length > 0 && (
                <section className="cloudcanvas-sidebar__section">
                  <div className="cloudcanvas-sidebar__section-title">Recent files</div>
                  <div className="cloudcanvas-sidebar__tree">
                    {recentDrawings.map((drawing) =>
                      renderDrawingRow(drawing, {
                        showProjectName: true,
                        recentLabel: true,
                      }),
                    )}
                  </div>
                </section>
              )}

              {state.status === "loading" && (
                <div className="cloudcanvas-sidebar__row">Loading workspace...</div>
              )}
              {state.status === "error" && (
                <div className="cloudcanvas-sidebar__row">Failed to load workspace.</div>
              )}
              {state.projects.map((project) => (
                <div key={project.id} className="cloudcanvas-sidebar__project">
                  <div
                    className={`cloudcanvas-sidebar__row cloudcanvas-sidebar__row--project ${
                      project.id === state.activeProjectId ? "is-active" : ""
                    }`}
                    onClick={() => workspace.setActiveProject(project.id)}
                  >
                    <span className="cloudcanvas-sidebar__icon cloudcanvas-sidebar__icon--project">
                      {ProjectIcon}
                    </span>
                    <span className="cloudcanvas-sidebar__label">{project.name}</span>
                    <div className="cloudcanvas-sidebar__row-actions">
                      <button
                        className="cloudcanvas-sidebar__icon-button"
                        type="button"
                        aria-label="Rename project"
                        onClick={(event) => {
                          event.stopPropagation();
                          setModal({
                            type: "renameProject",
                            id: project.id,
                            name: project.name,
                          });
                        }}
                      >
                        {DotsIcon}
                      </button>
                      <button
                        className="cloudcanvas-sidebar__icon-button"
                        type="button"
                        aria-label="Delete project"
                        onClick={(event) => {
                          event.stopPropagation();
                          setModal({
                            type: "deleteProject",
                            id: project.id,
                            name: project.name,
                          });
                        }}
                      >
                        {TrashIcon}
                      </button>
                    </div>
                  </div>
                  <div className="cloudcanvas-sidebar__tree cloudcanvas-sidebar__tree--drawings">
                    {renderDrawings(project.id)}
                  </div>
                </div>
              ))}
            </>
          )}
        </div>

        {modal?.type === "createProject" && (
          <WorkspaceModal
            isOpen
            title="New project"
            confirmLabel="Create"
            placeholder="Project name"
            onClose={() => setModal(null)}
            onConfirm={async (value) => {
              if (!value.trim()) {
                return;
              }
              try {
                const project = await workspace.createProject(value.trim());
                setModal(null);
                onToast?.(`Created project "${project.name}"`);
              } catch (error) {
                onToast?.("Failed to create project", {
                  closable: true,
                  duration: 4000,
                });
              }
            }}
          />
        )}
        {modal?.type === "renameProject" && (
          <WorkspaceModal
            isOpen
            title="Rename project"
            confirmLabel="Save"
            defaultValue={modal.name}
            onClose={() => setModal(null)}
            onConfirm={async (value) => {
              if (!value.trim()) {
                return;
              }
              await workspace.renameProject(modal.id, value.trim());
              setModal(null);
            }}
          />
        )}
        {modal?.type === "deleteProject" && (
          <WorkspaceModal
            isOpen
            title="Delete project"
            description="This will remove the project and its drawings."
            confirmLabel="Delete"
            tone="danger"
            showInput={false}
            onClose={() => setModal(null)}
            onConfirm={async () => {
              await workspace.deleteProject(modal.id);
              setModal(null);
            }}
          />
        )}
        {modal?.type === "createDrawing" && (
          <WorkspaceModal
            isOpen
            title="New drawing"
            confirmLabel="Create"
            placeholder="Drawing title"
            onClose={() => setModal(null)}
            onConfirm={async (value) => {
              if (!value.trim()) {
                return;
              }
              try {
                const drawing = await workspace.createDrawing({
                  title: value.trim(),
                  projectId: modal.projectId,
                });
                setModal(null);
                onToast?.(`Created file "${drawing.title}"`);
              } catch (error) {
                onToast?.("Failed to create file", {
                  closable: true,
                  duration: 4000,
                });
              }
            }}
          />
        )}
        {modal?.type === "renameDrawing" && (
          <WorkspaceModal
            isOpen
            title="Rename drawing"
            confirmLabel="Save"
            defaultValue={modal.title}
            onClose={() => setModal(null)}
            onConfirm={async (value) => {
              if (!value.trim()) {
                return;
              }
              await workspace.renameDrawing(modal.id, value.trim());
              setModal(null);
            }}
          />
        )}
        {modal?.type === "deleteDrawing" && (
          <WorkspaceModal
            isOpen
            title="Delete drawing"
            description="This will move the drawing to trash."
            confirmLabel="Delete"
            tone="danger"
            showInput={false}
            onClose={() => setModal(null)}
            onConfirm={async () => {
              await workspace.deleteDrawing(modal.id);
              setModal(null);
            }}
          />
        )}
        {modal?.type === "purgeDrawing" && (
          <WorkspaceModal
            isOpen
            title="Delete drawing permanently"
            description="This will permanently remove the drawing. This action cannot be undone."
            confirmLabel="Delete permanently"
            tone="danger"
            showInput={false}
            onClose={() => setModal(null)}
            onConfirm={async () => {
              await workspace.purgeDrawing(modal.id);
              setModal(null);
            }}
          />
        )}
      </div>
    </Sidebar>
  );
};
