import {
  Excalidraw,
  TTDDialogTrigger,
  CaptureUpdateAction,
  Sidebar,
} from "@excalidraw/excalidraw";
import { trackEvent } from "@excalidraw/excalidraw/analytics";
import {
  CommandPalette,
  DEFAULT_CATEGORIES,
} from "@excalidraw/excalidraw/components/CommandPalette/CommandPalette";
import { ErrorDialog } from "@excalidraw/excalidraw/components/ErrorDialog";
import { OverwriteConfirmDialog } from "@excalidraw/excalidraw/components/OverwriteConfirm/OverwriteConfirm";
import { openConfirmModal } from "@excalidraw/excalidraw/components/OverwriteConfirm/OverwriteConfirmState";
import { ShareableLinkDialog } from "@excalidraw/excalidraw/components/ShareableLinkDialog";
import Trans from "@excalidraw/excalidraw/components/Trans";
import {
  APP_NAME,
  EVENT,
  THEME,
  VERSION_TIMEOUT,
  debounce,
  getVersion,
  getFrame,
  isTestEnv,
  preventUnload,
  resolvablePromise,
  isDevEnv,
} from "@excalidraw/common";
import polyfill from "@excalidraw/excalidraw/polyfill";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadFromBlob } from "@excalidraw/excalidraw/data/blob";
import { loadFromJSON } from "@excalidraw/excalidraw/data/json";
import { useCallbackRefState } from "@excalidraw/excalidraw/hooks/useCallbackRefState";
import { t } from "@excalidraw/excalidraw/i18n";

import {
  GithubIcon,
  share,
  sidebarRightIcon,
} from "@excalidraw/excalidraw/components/icons";
import { isElementLink } from "@excalidraw/element";
import {
  bumpElementVersions,
  restoreAppState,
  restoreElements,
} from "@excalidraw/excalidraw/data/restore";
import { newElementWith } from "@excalidraw/element";
import { isInitializedImageElement } from "@excalidraw/element";
import clsx from "clsx";
import {
  parseLibraryTokensFromUrl,
  useHandleLibrary,
} from "@excalidraw/excalidraw/data/library";

import type { RestoredDataState } from "@excalidraw/excalidraw/data/restore";
import type {
  FileId,
  NonDeletedExcalidrawElement,
  OrderedExcalidrawElement,
} from "@excalidraw/element/types";
import type {
  AppState,
  ExcalidrawImperativeAPI,
  BinaryFiles,
  ExcalidrawInitialDataState,
  UIAppState,
} from "@excalidraw/excalidraw/types";
import type { ResolvablePromise } from "@excalidraw/common/utils";

import CustomStats from "./CustomStats";
import {
  Provider,
  useAtom,
  useAtomValue,
  appJotaiStore,
} from "./app-jotai";
import {
  FIREBASE_STORAGE_PREFIXES,
  GITHUB_REPO_URL,
  STORAGE_KEYS,
  SYNC_BROWSER_TABS_TIMEOUT,
} from "./app_constants";

import { AppFooter } from "./components/AppFooter";
import { AppMainMenu } from "./components/AppMainMenu";
import { LoginScreen } from "./components/LoginScreen";
import { AppWelcomeScreen } from "./components/AppWelcomeScreen";
import { TopErrorBoundary } from "./components/TopErrorBoundary";
import {
  ProjectSidebar,
  CLOUDCANVAS_SIDEBAR_NAME,
} from "./components/workspace/ProjectSidebar";

import { importFromBackend } from "./data";

import { updateStaleImageStatuses } from "./data/FileManager";
import { CloudData } from "./data/CloudData";
import { cloudApi, type Drawing } from "./data/cloudApi";
import {
  importFromLocalStorage,
} from "./data/localStorage";

import { loadFilesFromFirebase } from "./data/firebase";
import {
  LibraryIndexedDBAdapter,
  LibraryLocalStorageMigrationAdapter,
  LocalData,
  localStorageQuotaExceededAtom,
} from "./data/LocalData";
import { isBrowserStorageStateNewer } from "./data/tabSync";
import {
  ShareDialog,
  shareDialogStateAtom,
  type ShareTarget,
} from "./share/ShareDialog";
import { ShareView } from "./share/ShareView";
import { useHandleAppTheme } from "./useHandleAppTheme";
import { getPreferredLanguage } from "./app-language/language-detector";
import { useAppLangCode } from "./app-language/language-state";
import DebugCanvas, {
  debugRenderer,
  isVisualDebuggerEnabled,
  loadSavedDebugState,
} from "./components/DebugCanvas";
import { AIComponents } from "./components/AI";
import { useAuth } from "./auth/useAuth";
import { useWorkspace } from "./state/workspace";
import { ShareFileManager } from "./data/ShareFileManager";

import "./index.scss";

polyfill();

window.EXCALIDRAW_THROTTLE_RENDER = true;

let isSelfEmbedding = false;

if (window.self !== window.top) {
  try {
    const parentUrl = new URL(document.referrer);
    const currentUrl = new URL(window.location.href);
    if (parentUrl.origin === currentUrl.origin) {
      isSelfEmbedding = true;
    }
  } catch (error) {
    // ignore
  }
}

const shareableLinkConfirmDialog = {
  title: t("overwriteConfirm.modal.shareableLink.title"),
  description: (
    <Trans
      i18nKey="overwriteConfirm.modal.shareableLink.description"
      bold={(text) => <strong>{text}</strong>}
      br={() => <br />}
    />
  ),
  actionLabel: t("overwriteConfirm.modal.shareableLink.button"),
  color: "danger",
} as const;

type ShareLinkData = {
  shareId: string;
  drawingId?: string | null;
};

type ShareSceneData = {
  shareId: string;
  targetType: "drawing" | "project";
  drawings?: Drawing[];
  drawing?: Drawing;
  drawingId?: string | null;
};

type InitializeSceneResult = {
  scene: ExcalidrawInitialDataState | null;
  isExternalScene: boolean;
  id?: string;
  key?: string;
  share?: ShareSceneData;
};

type ShareViewState = {
  shareId: string;
  targetType: "drawing" | "project";
  drawings: Drawing[];
  activeDrawingId?: string | null;
};

const getShareLinkData = (): ShareLinkData | null => {
  if (typeof window === "undefined") {
    return null;
  }
  const url = new URL(window.location.href);
  const shareId = url.searchParams.get("share");
  const drawingId = url.searchParams.get("drawing");
  if (shareId) {
    return { shareId, drawingId };
  }
  if (url.hash) {
    const hashParams = new URLSearchParams(url.hash.slice(1));
    const hashShareId = hashParams.get("share");
    if (hashShareId) {
      return { shareId: hashShareId, drawingId: hashParams.get("drawing") };
    }
  }
  return null;
};

const isPublicShareView = () => {
  if (typeof window === "undefined") {
    return false;
  }
  const searchParams = new URLSearchParams(window.location.search);
  const hash = window.location.hash;
  return (
    !!getShareLinkData() ||
    searchParams.has("id") ||
    /^#json=/.test(hash) ||
    /^#url=/.test(hash)
  );
};

const initializeScene = async (opts: {
  excalidrawAPI: ExcalidrawImperativeAPI;
  cloud?: {
    enabled: boolean;
    loadScene: () => Promise<ExcalidrawInitialDataState | null>;
  };
}): Promise<InitializeSceneResult> => {
  const searchParams = new URLSearchParams(window.location.search);
  const id = searchParams.get("id");
  const jsonBackendMatch = window.location.hash.match(
    /^#json=([a-zA-Z0-9_-]+),([a-zA-Z0-9_-]+)$/,
  );
  const externalUrlMatch = window.location.hash.match(/^#url=(.*)$/);
  const shareLinkData = getShareLinkData();

  const localDataState = importFromLocalStorage();

  let scene: Omit<
    RestoredDataState,
    // we're not storing files in the scene database/localStorage, and instead
    // fetch them async from a different store
    "files"
  > & {
    scrollToContent?: boolean;
  } = {
    elements: restoreElements(localDataState?.elements, null, {
      repairBindings: true,
      deleteInvisibleElements: true,
    }),
    appState: restoreAppState(localDataState?.appState, null),
  };

  const isExternalScene = !!(id || jsonBackendMatch || shareLinkData);
  let shareScene: ShareSceneData | undefined;
  if (isExternalScene) {
    if (
      // don't prompt if scene is empty
      !scene.elements.length ||
      // otherwise, prompt whether user wants to override current scene
      (await openConfirmModal(shareableLinkConfirmDialog))
    ) {
      if (shareLinkData) {
        try {
          const response = shareLinkData.drawingId
            ? await cloudApi.getShareDrawing(
                shareLinkData.shareId,
                shareLinkData.drawingId,
              )
            : await cloudApi.getShare(shareLinkData.shareId);
          let sharedDrawings =
            "drawings" in response ? response.drawings : undefined;
          let shareDrawing = response.drawing;
          let shareContent = response.content;
          if (
            shareLinkData.drawingId &&
            response.share.targetType !== "drawing"
          ) {
            const listResponse = await cloudApi.getShare(
              shareLinkData.shareId,
            );
            sharedDrawings = listResponse.drawings;
          }
          const fallbackDrawingId =
            shareLinkData.drawingId ??
            shareDrawing?.id ??
            sharedDrawings?.[0]?.id ??
            null;
          if (
            !shareContent &&
            fallbackDrawingId &&
            response.share.targetType !== "drawing"
          ) {
            const drawingResponse = await cloudApi.getShareDrawing(
              shareLinkData.shareId,
              fallbackDrawingId,
            );
            shareDrawing = drawingResponse.drawing;
            shareContent = drawingResponse.content;
          }
          shareScene = {
            shareId: shareLinkData.shareId,
            targetType: response.share.targetType,
            drawings:
              sharedDrawings ??
              (shareDrawing ? [shareDrawing] : undefined),
            drawing: shareDrawing,
            drawingId: fallbackDrawingId,
          };
          if (shareContent) {
            const parsed =
              typeof shareContent === "string"
                ? JSON.parse(shareContent)
                : shareContent;
            const data = parsed as RestoredDataState;
            scene = {
              elements: bumpElementVersions(
                restoreElements(data.elements, null, {
                  repairBindings: true,
                  deleteInvisibleElements: true,
                }),
                localDataState?.elements,
              ),
              appState: restoreAppState(
                data.appState || {},
                localDataState?.appState,
              ),
            };
          } else {
            scene = {
              elements: [],
              appState: restoreAppState({}, localDataState?.appState),
            };
          }
        } catch (error) {
          return {
            scene: {
              appState: {
                errorMessage: t("alerts.importBackendFailed"),
              },
            },
            isExternalScene: true,
            share: shareScene,
          };
        }
      } else if (jsonBackendMatch) {
        const imported = await importFromBackend(
          jsonBackendMatch[1],
          jsonBackendMatch[2],
        );

        scene = {
          elements: bumpElementVersions(
            restoreElements(imported.elements, null, {
              repairBindings: true,
              deleteInvisibleElements: true,
            }),
            localDataState?.elements,
          ),
          appState: restoreAppState(
            imported.appState,
            // local appState when importing from backend to ensure we restore
            // localStorage user settings which we do not persist on server.
            localDataState?.appState,
          ),
        };
      }
      scene.scrollToContent = true;
      if (!shareLinkData) {
        window.history.replaceState({}, APP_NAME, window.location.origin);
      }
    } else {
      // https://github.com/excalidraw/excalidraw/issues/1919
      if (document.hidden) {
        return new Promise((resolve, reject) => {
          window.addEventListener(
            "focus",
            () => initializeScene(opts).then(resolve).catch(reject),
            {
              once: true,
            },
          );
        });
      }

      window.history.replaceState({}, APP_NAME, window.location.origin);
    }
  } else if (externalUrlMatch) {
    window.history.replaceState({}, APP_NAME, window.location.origin);

    const url = externalUrlMatch[1];
    try {
      const request = await fetch(window.decodeURIComponent(url));
      const data = await loadFromBlob(await request.blob(), null, null);
      if (
        !scene.elements.length ||
        (await openConfirmModal(shareableLinkConfirmDialog))
      ) {
        return { scene: data, isExternalScene };
      }
    } catch (error: any) {
      return {
        scene: {
          appState: {
            errorMessage: t("alerts.invalidSceneUrl"),
          },
        },
        isExternalScene,
      };
    }
  }

  if (shareScene) {
    return {
      scene,
      isExternalScene: true,
      share: shareScene,
    };
  }
  if (opts.cloud?.enabled) {
    const cloudScene = await opts.cloud.loadScene();
    if (cloudScene) {
      return { scene: cloudScene, isExternalScene: false };
    }
  }

  if (scene) {
    return isExternalScene && jsonBackendMatch
      ? {
          scene,
          isExternalScene,
          id: jsonBackendMatch[1],
          key: jsonBackendMatch[2],
        }
      : { scene, isExternalScene: false };
  }
  return { scene: null, isExternalScene: false };
};

const ExcalidrawWrapper = () => {
  const [errorMessage, setErrorMessage] = useState("");

  const { editorTheme, appTheme, setAppTheme } = useHandleAppTheme();

  const [langCode, setLangCode] = useAppLangCode();

  const { state: authState, login, logout } = useAuth();
  const [isPublicView, setIsPublicView] = useState(isPublicShareView());
  const allowApp = isPublicView || authState.status === "authenticated";
  const workspace = useWorkspace();
  const cloudDataRef = useRef<CloudData | null>(null);
  const [shareView, setShareView] = useState<ShareViewState | null>(null);
  const shareViewRef = useRef<ShareViewState | null>(null);
  const shareFileManagerRef = useRef<ShareFileManager | null>(null);
  const hasInitializedSceneRef = useRef(false);
  const hasLoadedWorkspaceRef = useRef(false);

  // initial state
  // ---------------------------------------------------------------------------

  const initialStatePromiseRef = useRef<{
    promise: ResolvablePromise<ExcalidrawInitialDataState | null>;
  }>({ promise: null! });
  if (!initialStatePromiseRef.current.promise) {
    initialStatePromiseRef.current.promise =
      resolvablePromise<ExcalidrawInitialDataState | null>();
  }

  const debugCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    trackEvent("load", "frame", getFrame());
    // Delayed so that the app has a time to load the latest SW
    setTimeout(() => {
      trackEvent("load", "version", getVersion());
    }, VERSION_TIMEOUT);
  }, []);

  useEffect(() => {
    const handleLocationChange = () => setIsPublicView(isPublicShareView());
    window.addEventListener("hashchange", handleLocationChange);
    window.addEventListener("popstate", handleLocationChange);
    return () => {
      window.removeEventListener("hashchange", handleLocationChange);
      window.removeEventListener("popstate", handleLocationChange);
    };
  }, []);

  useEffect(() => {
    if (authState.status === "authenticated" && !isPublicView) {
      if (!hasLoadedWorkspaceRef.current) {
        hasLoadedWorkspaceRef.current = true;
        workspace.ensureDefaults();
      }
    }
  }, [authState.status, isPublicView]);

  const [excalidrawAPI, excalidrawRefCallback] =
    useCallbackRefState<ExcalidrawImperativeAPI>();

  const showToast = useCallback(
    (
      message: string,
      options?: { duration?: number; closable?: boolean },
    ) => {
      if (!excalidrawAPI) {
        return;
      }
      excalidrawAPI.setToast({
        message,
        duration: options?.duration ?? 2600,
        closable: options?.closable,
      });
    },
    [excalidrawAPI],
  );

  if (!cloudDataRef.current) {
    cloudDataRef.current = new CloudData();
  }
  if (!shareFileManagerRef.current) {
    shareFileManagerRef.current = new ShareFileManager(
      () => shareViewRef.current?.shareId ?? null,
    );
  }

  useEffect(() => {
    shareViewRef.current = shareView;
  }, [shareView]);

  useEffect(() => {
    if (!isPublicView) {
      setShareView(null);
    }
  }, [isPublicView]);

  useEffect(() => {
    if (shareView?.shareId) {
      shareFileManagerRef.current?.reset();
    }
  }, [shareView?.shareId]);

  useEffect(() => {
    cloudDataRef.current?.setDrawingId(workspace.state.activeDrawingId ?? null);
  }, [workspace.state.activeDrawingId]);

  const [, setShareDialogState] = useAtom(shareDialogStateAtom);

  useHandleLibrary({
    excalidrawAPI,
    adapter: LibraryIndexedDBAdapter,
    // TODO maybe remove this in several months (shipped: 24-03-11)
    migrationAdapter: LibraryLocalStorageMigrationAdapter,
  });

  const [, forceRefresh] = useState(false);
  const useCloudScene = !isPublicView && authState.status === "authenticated";
  const [workspaceSidebarDocked, setWorkspaceSidebarDocked] = useState(() => {
    try {
      return (
        window.localStorage.getItem(
          STORAGE_KEYS.LOCAL_STORAGE_WORKSPACE_SIDEBAR_DOCKED,
        ) === "true"
      );
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.LOCAL_STORAGE_WORKSPACE_SIDEBAR_DOCKED,
        workspaceSidebarDocked ? "true" : "false",
      );
    } catch {
      // ignore storage write failures
    }
  }, [workspaceSidebarDocked]);

  const loadCloudScene = useCallback(async () => {
    const drawingId = workspace.state.activeDrawingId;
    if (!drawingId) {
      return null;
    }
    const localDataState = importFromLocalStorage();
    try {
      const { content } = await cloudApi.getDrawingContent(drawingId);
      const parsed =
        typeof content === "string" ? JSON.parse(content) : content;
      const data = parsed as RestoredDataState;
      return {
        elements: restoreElements(data.elements || [], null, {
          repairBindings: true,
          deleteInvisibleElements: true,
        }),
        appState: restoreAppState(
          data.appState || {},
          localDataState?.appState,
        ),
      };
    } catch (error) {
      console.warn("Failed to load cloud scene", error);
      return {
        elements: [],
        appState: restoreAppState({}, localDataState?.appState),
      };
    }
  }, [workspace.state.activeDrawingId]);

  useEffect(() => {
    if (isDevEnv()) {
      const debugState = loadSavedDebugState();

      if (debugState.enabled && !window.visualDebug) {
        window.visualDebug = {
          data: [],
        };
      } else {
        delete window.visualDebug;
      }
      forceRefresh((prev) => !prev);
    }
  }, [excalidrawAPI]);

  useEffect(() => {
    if (!allowApp) {
      return;
    }
    if (useCloudScene && workspace.state.status !== "ready") {
      return;
    }
    if (hasInitializedSceneRef.current) {
      return;
    }
    if (!excalidrawAPI) {
      return;
    }

    const loadImages = (
      data: InitializeSceneResult,
      isInitialLoad = false,
    ) => {
      if (!data.scene) {
        return;
      }
      const fileManager = data.share
        ? shareFileManagerRef.current
        : useCloudScene
          ? cloudDataRef.current?.fileStorage
          : LocalData.fileStorage;

      const fileIds =
        data.scene.elements?.reduce((acc, element) => {
          if (isInitializedImageElement(element)) {
            return acc.concat(element.fileId);
          }
          return acc;
        }, [] as FileId[]) || [];

      if (data.share) {
        if (fileIds.length) {
          fileManager
            ?.getFiles(fileIds)
            .then(({ loadedFiles, erroredFiles }) => {
              if (loadedFiles.length) {
                excalidrawAPI.addFiles(loadedFiles);
              }
              updateStaleImageStatuses({
                excalidrawAPI,
                erroredFiles,
                elements: excalidrawAPI.getSceneElementsIncludingDeleted(),
              });
            });
        }
        return;
      }

      if (data.isExternalScene) {
        if (!data.key) {
          return;
        }
        loadFilesFromFirebase(
          `${FIREBASE_STORAGE_PREFIXES.shareLinkFiles}/${data.id}`,
          data.key,
          fileIds,
        ).then(({ loadedFiles, erroredFiles }) => {
          excalidrawAPI.addFiles(loadedFiles);
          updateStaleImageStatuses({
            excalidrawAPI,
            erroredFiles,
            elements: excalidrawAPI.getSceneElementsIncludingDeleted(),
          });
        });
        return;
      }

      if (isInitialLoad) {
        if (fileIds.length) {
          fileManager
            ?.getFiles(fileIds)
            .then(({ loadedFiles, erroredFiles }) => {
              if (loadedFiles.length) {
                excalidrawAPI.addFiles(loadedFiles);
              }
              updateStaleImageStatuses({
                excalidrawAPI,
                erroredFiles,
                elements: excalidrawAPI.getSceneElementsIncludingDeleted(),
              });
            });
        }
        // on fresh load, clear unused files from IDB (from previous
        // session)
        fileManager?.clearObsoleteFiles({ currentFileIds: fileIds });
      }
    };

    initializeScene({
      excalidrawAPI,
      cloud: useCloudScene
        ? {
            enabled: true,
            loadScene: loadCloudScene,
          }
        : undefined,
    }).then(async (data) => {
      loadImages(data, /* isInitialLoad */ true);
      if (data.share) {
        setShareView({
          shareId: data.share.shareId,
          targetType: data.share.targetType,
          drawings:
            data.share.drawings ??
            (data.share.drawing ? [data.share.drawing] : []),
          activeDrawingId:
            data.share.drawingId ?? data.share.drawing?.id ?? null,
        });
      } else {
        setShareView(null);
      }
      initialStatePromiseRef.current.promise.resolve(data.scene);
      hasInitializedSceneRef.current = true;
    });

    const onHashChange = async (event: HashChangeEvent) => {
      event.preventDefault();
      const libraryUrlTokens = parseLibraryTokensFromUrl();
      if (!libraryUrlTokens) {
        excalidrawAPI.updateScene({ appState: { isLoading: true } });

        initializeScene({ excalidrawAPI }).then((data) => {
          loadImages(data);
          if (data.share) {
            setShareView({
              shareId: data.share.shareId,
              targetType: data.share.targetType,
              drawings:
                data.share.drawings ??
                (data.share.drawing ? [data.share.drawing] : []),
              activeDrawingId:
                data.share.drawingId ?? data.share.drawing?.id ?? null,
            });
          } else {
            setShareView(null);
          }
          if (data.scene) {
            excalidrawAPI.updateScene({
              elements: restoreElements(data.scene.elements, null, {
                repairBindings: true,
              }),
              appState: restoreAppState(data.scene.appState, null),
              captureUpdate: CaptureUpdateAction.IMMEDIATELY,
            });
          }
        });
      }
    };

    const syncData = debounce(() => {
      if (isTestEnv()) {
        return;
      }
      if (isPublicView) {
        return;
      }
      if (useCloudScene) {
        return;
      }
      if (!document.hidden) {
        // don't sync if local state is newer or identical to browser state
        if (isBrowserStorageStateNewer(STORAGE_KEYS.VERSION_DATA_STATE)) {
          const localDataState = importFromLocalStorage();
          setLangCode(getPreferredLanguage());
          excalidrawAPI.updateScene({
            ...localDataState,
            captureUpdate: CaptureUpdateAction.NEVER,
          });
          LibraryIndexedDBAdapter.load().then((data) => {
            if (data) {
              excalidrawAPI.updateLibrary({
                libraryItems: data.libraryItems,
              });
            }
          });
        }

        if (isBrowserStorageStateNewer(STORAGE_KEYS.VERSION_FILES)) {
          const elements = excalidrawAPI.getSceneElementsIncludingDeleted();
          const currFiles = excalidrawAPI.getFiles();
          const fileIds =
            elements?.reduce((acc, element) => {
              if (
                isInitializedImageElement(element) &&
                // only load and update images that aren't already loaded
                !currFiles[element.fileId]
              ) {
                return acc.concat(element.fileId);
              }
              return acc;
            }, [] as FileId[]) || [];
          if (fileIds.length) {
            LocalData.fileStorage
              .getFiles(fileIds)
              .then(({ loadedFiles, erroredFiles }) => {
                if (loadedFiles.length) {
                  excalidrawAPI.addFiles(loadedFiles);
                }
                updateStaleImageStatuses({
                  excalidrawAPI,
                  erroredFiles,
                  elements: excalidrawAPI.getSceneElementsIncludingDeleted(),
                });
              });
          }
        }
      }
    }, SYNC_BROWSER_TABS_TIMEOUT);

    const onUnload = () => {
      if (useCloudScene) {
        cloudDataRef.current?.flushSave();
      } else {
        LocalData.flushSave();
      }
    };

    const visibilityChange = (event: FocusEvent | Event) => {
      if (event.type === EVENT.BLUR || document.hidden) {
        if (useCloudScene) {
          cloudDataRef.current?.flushSave();
        } else {
          LocalData.flushSave();
        }
      }
      if (
        event.type === EVENT.VISIBILITY_CHANGE ||
        event.type === EVENT.FOCUS
      ) {
        syncData();
      }
    };

    window.addEventListener(EVENT.HASHCHANGE, onHashChange, false);
    window.addEventListener(EVENT.UNLOAD, onUnload, false);
    window.addEventListener(EVENT.BLUR, visibilityChange, false);
    document.addEventListener(EVENT.VISIBILITY_CHANGE, visibilityChange, false);
    window.addEventListener(EVENT.FOCUS, visibilityChange, false);
    return () => {
      window.removeEventListener(EVENT.HASHCHANGE, onHashChange, false);
      window.removeEventListener(EVENT.UNLOAD, onUnload, false);
      window.removeEventListener(EVENT.BLUR, visibilityChange, false);
      window.removeEventListener(EVENT.FOCUS, visibilityChange, false);
      document.removeEventListener(
        EVENT.VISIBILITY_CHANGE,
        visibilityChange,
        false,
      );
    };
  }, [
    allowApp,
    isPublicView,
    excalidrawAPI,
    setLangCode,
    useCloudScene,
    loadCloudScene,
    workspace.state.status,
  ]);

  useEffect(() => {
    if (!allowApp || !useCloudScene) {
      return;
    }
    if (!excalidrawAPI || !workspace.state.activeDrawingId) {
      return;
    }
    if (!hasInitializedSceneRef.current) {
      return;
    }
    loadCloudScene().then((scene) => {
      if (!scene) {
        return;
      }
      excalidrawAPI.updateScene({
        elements: restoreElements(scene.elements || [], null, {
          repairBindings: true,
        }),
        appState: restoreAppState(scene.appState || {}, excalidrawAPI.getAppState()),
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
    });
  }, [
    allowApp,
    useCloudScene,
    workspace.state.activeDrawingId,
    excalidrawAPI,
    loadCloudScene,
  ]);

  useEffect(() => {
    const unloadHandler = (event: BeforeUnloadEvent) => {
      if (useCloudScene) {
        cloudDataRef.current?.flushSave();
      } else {
        LocalData.flushSave();
      }

      if (
        excalidrawAPI &&
        (useCloudScene
          ? cloudDataRef.current?.fileStorage?.shouldPreventUnload(
              excalidrawAPI.getSceneElements(),
            )
          : LocalData.fileStorage.shouldPreventUnload(
              excalidrawAPI.getSceneElements(),
            ))
      ) {
        if (import.meta.env.VITE_APP_DISABLE_PREVENT_UNLOAD !== "true") {
          preventUnload(event);
        } else {
          console.warn(
            "preventing unload disabled (VITE_APP_DISABLE_PREVENT_UNLOAD)",
          );
        }
      }
    };
    window.addEventListener(EVENT.BEFORE_UNLOAD, unloadHandler);
    return () => {
      window.removeEventListener(EVENT.BEFORE_UNLOAD, unloadHandler);
    };
  }, [excalidrawAPI]);

  const onChange = (
    elements: readonly OrderedExcalidrawElement[],
    appState: AppState,
    files: BinaryFiles,
  ) => {
    if (isPublicView) {
      return;
    }

    const cloudData = cloudDataRef.current;
    const fileStorage = useCloudScene
      ? cloudData?.fileStorage
      : LocalData.fileStorage;

    const shouldSave = useCloudScene
      ? !cloudData?.isSavePaused()
      : !LocalData.isSavePaused();

    if (shouldSave) {
      const saveFn = useCloudScene
        ? cloudData?.save
        : LocalData.save;
      saveFn?.(elements, appState, files, () => {
        if (excalidrawAPI && fileStorage) {
          let didChange = false;

          const updatedElements = excalidrawAPI
            .getSceneElementsIncludingDeleted()
            .map((element) => {
              if (fileStorage.shouldUpdateImageElementStatus(element)) {
                const newElement = newElementWith(element, { status: "saved" });
                if (newElement !== element) {
                  didChange = true;
                }
                return newElement;
              }
              return element;
            });

          if (didChange) {
            excalidrawAPI.updateScene({
              elements: updatedElements,
              captureUpdate: CaptureUpdateAction.NEVER,
            });
          }
        }
      });
    }

    // Render the debug scene if the debug canvas is available
    if (debugCanvasRef.current && excalidrawAPI) {
      debugRenderer(
        debugCanvasRef.current,
        appState,
        elements,
        window.devicePixelRatio,
      );
    }
  };

  const [latestShareableLink, setLatestShareableLink] = useState<string | null>(
    null,
  );

  const createShareLink = async (
    target: ShareTarget,
    expiresAt?: string | null,
  ) => {
    if (!target?.id) {
      throw new Error("Select a drawing before sharing.");
    }
    cloudDataRef.current?.flushSave();
    const { share } = await cloudApi.createShare({
      targetType: target.type,
      targetId: target.id,
      ...(expiresAt ? { expiresAt } : {}),
    });
    const url = new URL(window.location.origin + window.location.pathname);
    url.searchParams.set("share", share.id);
    // If later we add non-drawing share targets (e.g. project), keep the
    // active drawing in the URL for convenience.
    if (target.type !== "drawing") {
      const activeDrawing = workspace.state.drawings.find(
        (drawing) => drawing.id === workspace.state.activeDrawingId,
      );
      const isRelevant = activeDrawing?.projectId === target.id;
      if (activeDrawing && isRelevant) {
        url.searchParams.set("drawing", activeDrawing.id);
      }
    }
    const shareUrl = url.toString();
    setLatestShareableLink(shareUrl);
    return shareUrl;
  };

  const onExportToBackend = async (
    exportedElements: readonly NonDeletedExcalidrawElement[],
    _appState: Partial<AppState>,
    _files: BinaryFiles,
  ) => {
    if (exportedElements.length === 0) {
      throw new Error(t("alerts.cannotExportEmptyCanvas"));
    }
    const drawingTarget = shareTargets.find(
      (target) => target.type === "drawing",
    );
    if (!drawingTarget) {
      throw new Error("Select a drawing before sharing.");
    }
    await createShareLink(drawingTarget);
  };

  const renderCustomStats = (
    elements: readonly NonDeletedExcalidrawElement[],
    appState: UIAppState,
  ) => {
    return (
      <CustomStats
        setToast={(message) => showToast(message)}
        appState={appState}
        elements={elements}
      />
    );
  };

  const renderTopLeftUI = useCallback(
    (isMobile: boolean) => {
      if (isMobile || !useCloudScene) {
        return null;
      }

      return (
        <div className="cloudcanvas-sidebar-trigger">
          <Sidebar.Trigger
            name={CLOUDCANVAS_SIDEBAR_NAME}
            icon={sidebarRightIcon}
            title="Workspace"
            className="default-sidebar-trigger"
          />
        </div>
      );
    },
    [useCloudScene],
  );

  const localStorageQuotaExceeded = useAtomValue(localStorageQuotaExceededAtom);

  const shareTargets = useMemo<ShareTarget[]>(() => {
    const targets: ShareTarget[] = [];
    const activeDrawing = workspace.state.drawings.find(
      (drawing) => drawing.id === workspace.state.activeDrawingId,
    );
    if (activeDrawing) {
      targets.push({
        type: "drawing",
        id: activeDrawing.id,
        label: "Share drawing",
        subtitle: activeDrawing.title || "Untitled",
      });
    }
    const activeProject = workspace.state.projects.find(
      (project) => project.id === workspace.state.activeProjectId,
    );
    if (activeProject) {
      targets.push({
        type: "project",
        id: activeProject.id,
        label: "Share project",
        subtitle: activeProject.name,
      });
    }
    return targets;
  }, [
    workspace.state.activeDrawingId,
    workspace.state.activeProjectId,
    workspace.state.drawings,
    workspace.state.projects,
  ]);

  const onImportDrawing = useCallback(async () => {
    if (!excalidrawAPI || !workspace.state.activeProjectId) {
      return;
    }
    try {
      const data = await loadFromJSON(
        excalidrawAPI.getAppState(),
        excalidrawAPI.getSceneElementsIncludingDeleted(),
      );
      if (!data) {
        return;
      }
      const title = data.appState?.name || "Imported drawing";
      const drawing = await workspace.createDrawing({
        title,
        projectId: workspace.state.activeProjectId,
      });
      await cloudApi.putDrawingContent(drawing.id, {
        elements: data.elements || [],
        appState: data.appState || {},
      });
      excalidrawAPI.updateScene({
        elements: restoreElements(data.elements || [], null, {
          repairBindings: true,
          deleteInvisibleElements: true,
        }),
        appState: restoreAppState(
          data.appState || {},
          excalidrawAPI.getAppState(),
        ),
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });

      showToast(`Imported "${title}"`);
    } catch (error) {
      console.error(error);
      setErrorMessage((error as Error).message || "Import failed");
      showToast("Import failed", { closable: true, duration: 4000 });
    }
  }, [
    excalidrawAPI,
    showToast,
    workspace,
    workspace.state.activeProjectId,
  ]);

  const openSharedDrawing = useCallback(
    async (drawingId: string) => {
      if (!excalidrawAPI || !shareView) {
        return;
      }
      try {
        const { content } = await cloudApi.getShareDrawing(
          shareView.shareId,
          drawingId,
        );
        const parsed =
          typeof content === "string" ? JSON.parse(content) : content;
        const data = parsed as RestoredDataState;
        const localDataState = importFromLocalStorage();
        const restoredElements = restoreElements(data.elements || [], null, {
          repairBindings: true,
          deleteInvisibleElements: true,
        });
        excalidrawAPI.updateScene({
          elements: restoredElements,
          appState: restoreAppState(
            data.appState || {},
            localDataState?.appState,
          ),
          captureUpdate: CaptureUpdateAction.IMMEDIATELY,
        });
        const fileIds =
          restoredElements.reduce((acc, element) => {
            if (isInitializedImageElement(element)) {
              return acc.concat(element.fileId);
            }
            return acc;
          }, [] as FileId[]) || [];
        if (fileIds.length) {
          shareFileManagerRef.current
            ?.getFiles(fileIds)
            .then(({ loadedFiles, erroredFiles }) => {
              if (loadedFiles.length) {
                excalidrawAPI.addFiles(loadedFiles);
              }
              updateStaleImageStatuses({
                excalidrawAPI,
                erroredFiles,
                elements: excalidrawAPI.getSceneElementsIncludingDeleted(),
              });
            });
        }
        const url = new URL(window.location.origin + window.location.pathname);
        url.searchParams.set("share", shareView.shareId);
        url.searchParams.set("drawing", drawingId);
        window.history.replaceState({}, APP_NAME, url.toString());
        setShareView((prev) =>
          prev ? { ...prev, activeDrawingId: drawingId } : prev,
        );
      } catch (error) {
        console.error("Failed to load shared drawing", error);
        setErrorMessage((error as Error).message || "Failed to load share");
      }
    },
    [excalidrawAPI, shareView],
  );

  // browsers generally prevent infinite self-embedding, there are
  // cases where it still happens, and while we disallow self-embedding
  // by not whitelisting our own origin, this serves as an additional guard
  if (isSelfEmbedding) {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          height: "100%",
        }}
      >
        <h1>I'm not a pretzel!</h1>
      </div>
    );
  }

  if (!allowApp) {
    return (
      <LoginScreen
        onLogin={login}
        isLoading={authState.isHandlingCallback}
        error={authState.error}
      />
    );
  }

  return (
    <div style={{ height: "100%" }} className="excalidraw-app">
      <Excalidraw
        excalidrawAPI={excalidrawRefCallback}
        onChange={onChange}
        initialData={initialStatePromiseRef.current.promise}
        viewModeEnabled={isPublicView}
        UIOptions={{
          canvasActions: {
            toggleTheme: true,
            export: isPublicView ? {} : { onExportToBackend },
            saveToActiveFile: !isPublicView,
            loadScene: !isPublicView,
            clearCanvas: !isPublicView,
            saveAsImage: true,
          },
        }}
        langCode={langCode}
        renderCustomStats={renderCustomStats}
        detectScroll={false}
        handleKeyboardGlobally={true}
        autoFocus={true}
        theme={editorTheme}
        renderTopLeftUI={renderTopLeftUI}
        onLinkOpen={(element, event) => {
          if (element.link && isElementLink(element.link)) {
            event.preventDefault();
            excalidrawAPI?.scrollToContent(element.link, { animate: true });
          }
        }}
      >
        {useCloudScene && !isPublicView && (
          <ProjectSidebar
            onImportDrawing={onImportDrawing}
            onToast={showToast}
            docked={workspaceSidebarDocked}
            onDock={setWorkspaceSidebarDocked}
          />
        )}
        <AppMainMenu
          isReadOnly={isPublicView}
          onShareLink={() => setShareDialogState({ isOpen: true })}
          theme={appTheme}
          setTheme={(theme) => setAppTheme(theme)}
          refresh={() => forceRefresh((prev) => !prev)}
          authUser={authState.user}
          onLogout={logout}
        />
        <AppWelcomeScreen isReadOnly={isPublicView} />
        <OverwriteConfirmDialog>
          <OverwriteConfirmDialog.Actions.ExportToImage />
          <OverwriteConfirmDialog.Actions.SaveToDisk />
        </OverwriteConfirmDialog>
        <AppFooter onChange={() => excalidrawAPI?.refresh()} />
        {excalidrawAPI && !isPublicView && (
          <AIComponents excalidrawAPI={excalidrawAPI} />
        )}

        <TTDDialogTrigger />
        {localStorageQuotaExceeded && (
          <div className="alert alert--danger">
            {t("alerts.localStorageQuotaExceeded")}
          </div>
        )}
        {latestShareableLink && (
          <ShareableLinkDialog
            link={latestShareableLink}
            onCloseRequest={() => setLatestShareableLink(null)}
            setErrorMessage={setErrorMessage}
          />
        )}
        {!isPublicView && (
          <ShareDialog
            targets={shareTargets}
            onCreateShareLink={async (target, expiresAt) => {
              try {
                return await createShareLink(target, expiresAt);
              } catch (error: any) {
                setErrorMessage(error.message);
                throw error;
              }
            }}
            onListShares={async (target) => {
              const { shares } = await cloudApi.listShares({
                targetType: target.type,
                targetId: target.id,
              });
              return shares;
            }}
            onUpdateShare={async (shareId, expiresAt) => {
              const { share } = await cloudApi.updateShare(shareId, {
                expiresAt,
              });
              return share;
            }}
            onDeleteShare={async (shareId) => {
              await cloudApi.deleteShare(shareId);
            }}
          />
        )}
        {isPublicView && shareView && (
          <ShareView
            targetType={shareView.targetType}
            drawings={shareView.drawings}
            activeDrawingId={shareView.activeDrawingId}
            onSelectDrawing={
              shareView.targetType === "drawing"
                ? undefined
                : openSharedDrawing
            }
          />
        )}

        {errorMessage && (
          <ErrorDialog onClose={() => setErrorMessage("")}>
            {errorMessage}
          </ErrorDialog>
        )}

        <CommandPalette
          customCommandPaletteItems={[
            {
              label: t("labels.share"),
              category: DEFAULT_CATEGORIES.app,
              predicate: () => !isPublicView,
              icon: share,
              keywords: [
                "link",
                "shareable",
                "readonly",
                "export",
                "publish",
                "snapshot",
                "url",
                "invite",
              ],
              perform: async () => {
                setShareDialogState({ isOpen: true });
              },
            },
            {
              label: "GitHub",
              icon: GithubIcon,
              category: DEFAULT_CATEGORIES.links,
              predicate: true,
              keywords: [
                "issues",
                "bugs",
                "requests",
                "report",
                "features",
                "social",
                "community",
              ],
              perform: () => {
                window.open(
                  GITHUB_REPO_URL,
                  "_blank",
                  "noopener noreferrer",
                );
              },
            },
            {
              ...CommandPalette.defaultItems.toggleTheme,
              perform: () => {
                setAppTheme(
                  editorTheme === THEME.DARK ? THEME.LIGHT : THEME.DARK,
                );
              },
            },
          ]}
        />
        {isVisualDebuggerEnabled() && excalidrawAPI && (
          <DebugCanvas
            appState={excalidrawAPI.getAppState()}
            scale={window.devicePixelRatio}
            ref={debugCanvasRef}
          />
        )}
      </Excalidraw>
    </div>
  );
};

const ExcalidrawApp = () => {
  return (
    <TopErrorBoundary>
      <Provider store={appJotaiStore}>
        <ExcalidrawWrapper />
      </Provider>
    </TopErrorBoundary>
  );
};

export default ExcalidrawApp;
