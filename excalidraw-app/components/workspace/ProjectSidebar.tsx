import React, { useEffect, useMemo, useState } from "react";

import {
  file,
  PlusIcon,
  DotsIcon,
  LoadIcon,
  TrashIcon,
  CloseIcon,
  searchIcon,
  historyIcon,
} from "@excalidraw/excalidraw/components/icons";
import { Sidebar } from "@excalidraw/excalidraw";

import { cloudApi, type Drawing } from "../../data/cloudApi";
import { useWorkspace } from "../../state/workspace";
import { WorkspaceModal } from "./WorkspaceModal";
import "./ProjectSidebar.scss";

const FileIcon = file;
const FolderIcon = LoadIcon;
const SearchIcon = searchIcon;
const HistoryIcon = historyIcon;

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
  const [searchQuery, setSearchQuery] = useState("");
  const [searchTag, setSearchTag] = useState("");
  const [searchStatus, setSearchStatus] = useState<
    "idle" | "loading" | "ready" | "error"
  >("idle");
  const [searchResults, setSearchResults] = useState<Drawing[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [tagInput, setTagInput] = useState("");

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

  const activeDrawing = useMemo(
    () => state.drawings.find((item) => item.id === state.activeDrawingId),
    [state.drawings, state.activeDrawingId],
  );

  const knownTags = useMemo(() => {
    const tags = new Set<string>();
    state.drawings.forEach((drawing) => {
      drawing.tags.forEach((tag) => tags.add(tag));
    });
    return Array.from(tags).sort();
  }, [state.drawings]);

  const projectNameById = useMemo(
    () => new Map(state.projects.map((project) => [project.id, project.name])),
    [state.projects],
  );

  const isSearchActive =
    view === "workspace" &&
    (searchQuery.trim().length > 0 || searchTag.trim().length > 0);

  useEffect(() => {
    if (view !== "workspace") {
      return;
    }
    const query = searchQuery.trim();
    const tag = searchTag.trim();
    if (!query && !tag) {
      setSearchStatus("idle");
      setSearchResults([]);
      setSearchError(null);
      return;
    }
    setSearchStatus("loading");
    setSearchError(null);
    const handle = window.setTimeout(async () => {
      try {
        const { drawings } = await cloudApi.getDrawings({
          q: query || undefined,
          tag: tag || undefined,
        });
        setSearchResults(drawings);
        setSearchStatus("ready");
      } catch (error) {
        setSearchStatus("error");
        setSearchError((error as Error).message);
      }
    }, 250);

    return () => window.clearTimeout(handle);
  }, [searchQuery, searchTag, view]);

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

  const renderSearchResults = () => {
    if (searchStatus === "loading") {
      return (
        <div className="cloudcanvas-sidebar__row">Searching drawings...</div>
      );
    }
    if (searchStatus === "error") {
      return (
        <div className="cloudcanvas-sidebar__row">
          Search failed{searchError ? `: ${searchError}` : "."}
        </div>
      );
    }
    if (searchStatus === "ready" && searchResults.length === 0) {
      return (
        <div className="cloudcanvas-sidebar__row">
          No drawings match this search.
        </div>
      );
    }
    return searchResults.map((drawing) => (
      <div
        key={drawing.id}
        className={`cloudcanvas-sidebar__row cloudcanvas-sidebar__row--drawing ${
          drawing.id === state.activeDrawingId ? "is-active" : ""
        }`}
        onClick={() => {
          workspace.setActiveDrawing(drawing.id);
          setSearchQuery("");
          setSearchTag("");
        }}
      >
        <span className="cloudcanvas-sidebar__icon">
          {FileIcon}
        </span>
        <div className="cloudcanvas-sidebar__label-group">
          <span className="cloudcanvas-sidebar__label">{drawing.title}</span>
          <span className="cloudcanvas-sidebar__meta">
            {projectNameById.get(drawing.projectId) || "Project"}
          </span>
        </div>
      </div>
    ));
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

  const handleTagSubmit = async () => {
    if (!activeDrawing) {
      return;
    }
    const parsedTags = tagInput
      .split(",")
      .map((tag) => tag.trim())
      .filter((tag) => tag.length > 0);
    if (parsedTags.length === 0) {
      return;
    }
    const nextTags = Array.from(
      new Set([...activeDrawing.tags, ...parsedTags]),
    );
    await workspace.updateDrawingTags(activeDrawing.id, nextTags);
    setTagInput("");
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
          <div className="cloudcanvas-sidebar__header-actions">
            <button
              className="cloudcanvas-sidebar__icon-button"
              aria-label="Create project"
              data-testid="workspace-create-project"
              onClick={() => setModal({ type: "createProject" })}
            >
              {PlusIcon}
            </button>
            <button
              className="cloudcanvas-sidebar__import"
              onClick={onImportDrawing}
            >
              Import
            </button>
          </div>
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

        {view === "workspace" && (
          <div className="cloudcanvas-sidebar__search">
            <label className="cloudcanvas-sidebar__search-field">
              <span className="cloudcanvas-sidebar__search-icon">
                {SearchIcon}
              </span>
              <input
                type="search"
                placeholder="Search drawings"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="cloudcanvas-sidebar__clear"
                  onClick={() => setSearchQuery("")}
                >
                  {CloseIcon}
                </button>
              )}
            </label>
            <label className="cloudcanvas-sidebar__search-field">
              <span className="cloudcanvas-sidebar__search-prefix">#</span>
              <input
                type="text"
                placeholder="Filter by tag"
                value={searchTag}
                onChange={(event) => setSearchTag(event.target.value)}
              />
              {searchTag && (
                <button
                  type="button"
                  className="cloudcanvas-sidebar__clear"
                  onClick={() => setSearchTag("")}
                >
                  {CloseIcon}
                </button>
              )}
            </label>
            {knownTags.length > 0 && (
              <div className="cloudcanvas-sidebar__tag-suggestions">
                {knownTags.map((tag) => (
                  <button
                    type="button"
                    key={tag}
                    className={`cloudcanvas-sidebar__tag-chip ${
                      tag === searchTag ? "is-active" : ""
                    }`}
                    onClick={() =>
                      setSearchTag((current) => (current === tag ? "" : tag))
                    }
                  >
                    #{tag}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="cloudcanvas-sidebar__list">
          {view === "trash" && renderTrashList()}
          {view === "workspace" && isSearchActive && renderSearchResults()}
          {view === "workspace" && !isSearchActive && (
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
                    <span className="cloudcanvas-sidebar__label">
                      {project.name}
                    </span>
                    <div className="cloudcanvas-sidebar__row-actions">
                      <button
                        className="cloudcanvas-sidebar__icon-button"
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
                        onClick={(event) => {
                          event.stopPropagation();
                          setModal({
                            type: "createDrawing",
                            projectId: project.id,
                          });
                        }}
                      >
                        {FileIcon}
                      </button>
                      <button
                        className="cloudcanvas-sidebar__icon-button"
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

        <div className="cloudcanvas-sidebar__panel">
          <div className="cloudcanvas-sidebar__panel-header">
            <span>Tags</span>
            {activeDrawing && (
              <span className="cloudcanvas-sidebar__panel-subtitle">
                {activeDrawing.title}
              </span>
            )}
          </div>
          {!activeDrawing && (
            <div className="cloudcanvas-sidebar__row">
              Select a drawing to manage tags.
            </div>
          )}
          {activeDrawing && (
            <>
              <div className="cloudcanvas-sidebar__tag-list">
                {activeDrawing.tags.map((tag) => (
                  <button
                    type="button"
                    key={tag}
                    className="cloudcanvas-sidebar__tag-chip is-closable"
                    onClick={() =>
                      void workspace.updateDrawingTags(
                        activeDrawing.id,
                        activeDrawing.tags.filter((item) => item !== tag),
                      )
                    }
                  >
                    #{tag}
                    {CloseIcon}
                  </button>
                ))}
                {activeDrawing.tags.length === 0 && (
                  <span className="cloudcanvas-sidebar__meta">
                    No tags added yet.
                  </span>
                )}
              </div>
              <form
                className="cloudcanvas-sidebar__tag-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  void handleTagSubmit();
                }}
              >
                <input
                  type="text"
                  placeholder="Add tags (comma separated)"
                  value={tagInput}
                  onChange={(event) => setTagInput(event.target.value)}
                />
                <button type="submit">Add</button>
              </form>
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
