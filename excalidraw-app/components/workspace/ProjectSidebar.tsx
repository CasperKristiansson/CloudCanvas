import React, { useEffect, useMemo, useState } from "react";

import {
  file,
  PlusIcon,
  DotsIcon,
  LoadIcon,
  TrashIcon,
  historyIcon,
  gridIcon,
} from "@excalidraw/excalidraw/components/icons";
import { Sidebar } from "@excalidraw/excalidraw";

import { useWorkspace } from "../../state/workspace";
import { WorkspaceModal } from "./WorkspaceModal";
import "./ProjectSidebar.scss";

const FileIcon = file;
const FolderIcon = LoadIcon;
const HistoryIcon = historyIcon;
const ProjectIcon = gridIcon;

export const CLOUDCANVAS_SIDEBAR_NAME = "cloudcanvas";

type ModalState =
  | { type: "createProject" }
  | { type: "renameProject"; id: string; name: string }
  | { type: "deleteProject"; id: string; name: string }
  | { type: "createFolder"; projectId: string; parentId?: string | null }
  | { type: "renameFolder"; id: string; name: string }
  | { type: "deleteFolder"; id: string; name: string }
  | { type: "createDrawing"; projectId: string; folderId?: string | null }
  | { type: "renameDrawing"; id: string; title: string }
  | { type: "deleteDrawing"; id: string; title: string }
  | { type: "purgeDrawing"; id: string; title: string }
  | null;

type ProjectSidebarProps = {
  onImportDrawing: () => void;
};

export const ProjectSidebar: React.FC<ProjectSidebarProps> = ({
  onImportDrawing,
}) => {
  const workspace = useWorkspace();
  const { state } = workspace;
  const [modal, setModal] = useState<ModalState>(null);
  const [view, setView] = useState<"workspace" | "trash">("workspace");

  const foldersByParent = useMemo(() => {
    const map = new Map<string, typeof state.folders>();
    state.folders.forEach((folderItem) => {
      const key = folderItem.parentId || "root";
      const list = map.get(key) ?? [];
      list.push(folderItem);
      map.set(key, list);
    });
    return map;
  }, [state.folders]);

  const drawingsByFolder = useMemo(() => {
    const map = new Map<string, typeof state.drawings>();
    state.drawings.forEach((drawing) => {
      const key = drawing.folderId || "root";
      const list = map.get(key) ?? [];
      list.push(drawing);
      map.set(key, list);
    });
    return map;
  }, [state.drawings]);

  useEffect(() => {
    if (view !== "trash") {
      return;
    }
    if (state.trashStatus === "idle") {
      void workspace.loadTrash();
    }
  }, [view, state.trashStatus, workspace]);

  const renderDrawings = (folderId: string | null, projectId: string) => {
    const key = folderId || "root";
    const drawings = drawingsByFolder.get(key) ?? [];
    return drawings
      .filter((drawing) => drawing.projectId === projectId)
      .map((drawing) => (
        <div
          key={drawing.id}
          className={`cloudcanvas-sidebar__row cloudcanvas-sidebar__row--drawing ${
            drawing.id === state.activeDrawingId ? "is-active" : ""
          }`}
          onClick={() => workspace.setActiveDrawing(drawing.id)}
        >
          <span className="cloudcanvas-sidebar__icon">
            {FileIcon}
          </span>
          <span className="cloudcanvas-sidebar__label">{drawing.title}</span>
          <button
            className="cloudcanvas-sidebar__action"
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
      ));
  };

  const renderFolders = (projectId: string, parentId?: string | null) => {
    const key = parentId || "root";
    const folders = foldersByParent.get(key) ?? [];
    return folders
      .filter((folderItem) => folderItem.projectId === projectId)
      .map((folderItem) => (
        <div key={folderItem.id} className="cloudcanvas-sidebar__folder">
          <div
            className={`cloudcanvas-sidebar__row cloudcanvas-sidebar__row--folder ${
              folderItem.id === state.activeFolderId ? "is-active" : ""
            }`}
            onClick={() => workspace.setActiveFolder(folderItem.id)}
          >
            <span className="cloudcanvas-sidebar__icon">
              {FolderIcon}
            </span>
            <span className="cloudcanvas-sidebar__label">{folderItem.name}</span>
            <button
              className="cloudcanvas-sidebar__action"
              onClick={(event) => {
                event.stopPropagation();
                setModal({
                  type: "createFolder",
                  projectId,
                  parentId: folderItem.id,
                });
              }}
            >
              {PlusIcon}
            </button>
            <button
              className="cloudcanvas-sidebar__action"
              onClick={(event) => {
                event.stopPropagation();
                setModal({
                  type: "createDrawing",
                  projectId,
                  folderId: folderItem.id,
                });
              }}
            >
              {FileIcon}
            </button>
            <button
              className="cloudcanvas-sidebar__action"
              onClick={(event) => {
                event.stopPropagation();
                setModal({
                  type: "renameFolder",
                  id: folderItem.id,
                  name: folderItem.name,
                });
              }}
            >
              {DotsIcon}
            </button>
            <button
              className="cloudcanvas-sidebar__action"
              onClick={(event) => {
                event.stopPropagation();
                setModal({
                  type: "deleteFolder",
                  id: folderItem.id,
                  name: folderItem.name,
                });
              }}
            >
              {TrashIcon}
            </button>
          </div>
          <div className="cloudcanvas-sidebar__tree">
            {renderFolders(projectId, folderItem.id)}
            {renderDrawings(folderItem.id, projectId)}
          </div>
        </div>
      ));
  };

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

  const renderTrashList = () => {
    if (state.trashStatus === "loading") {
      return <div className="cloudcanvas-sidebar__row">Loading trash...</div>;
    }
    if (state.trashStatus === "error") {
      return (
        <div className="cloudcanvas-sidebar__row">
          Failed to load trash.
        </div>
      );
    }
    if (state.trash.length === 0) {
      return <div className="cloudcanvas-sidebar__row">Trash is empty.</div>;
    }
    return state.trash.map((drawing) => (
      <div
        key={drawing.id}
        className="cloudcanvas-sidebar__row cloudcanvas-sidebar__row--trash"
      >
        <span className="cloudcanvas-sidebar__icon">
          {FileIcon}
        </span>
        <div className="cloudcanvas-sidebar__label-group">
          <span className="cloudcanvas-sidebar__label">{drawing.title}</span>
          <span className="cloudcanvas-sidebar__meta">
            Trashed {formatDate(drawing.trashedAt || drawing.updatedAt)}
          </span>
        </div>
        <button
          className="cloudcanvas-sidebar__action"
          onClick={() => void workspace.restoreDrawing(drawing.id)}
        >
          {HistoryIcon}
        </button>
        <button
          className="cloudcanvas-sidebar__action"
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
      className="cloudcanvas-sidebar cloudcanvas-sidebar--left"
    >
      <div className="cloudcanvas-sidebar__content">
        <div className="cloudcanvas-sidebar__header">
          <div>
            <span className="cloudcanvas-sidebar__eyebrow">Workspace</span>
            <h3>Projects</h3>
          </div>
        </div>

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
            className={`cloudcanvas-sidebar__tab ${
              view === "workspace" ? "is-active" : ""
            }`}
            onClick={() => setView("workspace")}
          >
            Workspace
          </button>
          <button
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
              {state.status === "loading" && (
                <div className="cloudcanvas-sidebar__row">
                  Loading workspace...
                </div>
              )}
              {state.status === "error" && (
                <div className="cloudcanvas-sidebar__row">
                  Failed to load workspace.
                </div>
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
                    <span className="cloudcanvas-sidebar__label">
                      {project.name}
                    </span>
                    <div className="cloudcanvas-sidebar__row-actions">
                      <button
                        className="cloudcanvas-sidebar__icon-button"
                        type="button"
                        aria-label="New folder"
                        onClick={(event) => {
                          event.stopPropagation();
                          setModal({
                            type: "createFolder",
                            projectId: project.id,
                          });
                        }}
                      >
                        {FolderIcon}
                      </button>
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
                  <div className="cloudcanvas-sidebar__tree">
                    {renderFolders(project.id, null)}
                    {renderDrawings(null, project.id)}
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
              await workspace.createProject(value.trim());
              setModal(null);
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
        {modal?.type === "createFolder" && (
          <WorkspaceModal
            isOpen
            title="New folder"
            confirmLabel="Create"
            placeholder="Folder name"
            onClose={() => setModal(null)}
            onConfirm={async (value) => {
              if (!value.trim()) {
                return;
              }
              await workspace.createFolder({
                name: value.trim(),
                projectId: modal.projectId,
                parentId: modal.parentId ?? null,
              });
              setModal(null);
            }}
          />
        )}
        {modal?.type === "renameFolder" && (
          <WorkspaceModal
            isOpen
            title="Rename folder"
            confirmLabel="Save"
            defaultValue={modal.name}
            onClose={() => setModal(null)}
            onConfirm={async (value) => {
              if (!value.trim()) {
                return;
              }
              await workspace.renameFolder(modal.id, value.trim());
              setModal(null);
            }}
          />
        )}
        {modal?.type === "deleteFolder" && (
          <WorkspaceModal
            isOpen
            title="Delete folder"
            description="This will remove the folder and its drawings."
            confirmLabel="Delete"
            tone="danger"
            showInput={false}
            onClose={() => setModal(null)}
            onConfirm={async () => {
              await workspace.deleteFolder(modal.id);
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
              await workspace.createDrawing({
                title: value.trim(),
                projectId: modal.projectId,
                folderId: modal.folderId ?? null,
              });
              setModal(null);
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
