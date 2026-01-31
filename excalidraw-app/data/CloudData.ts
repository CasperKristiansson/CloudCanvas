import { debounce } from "@excalidraw/common";
import { serializeAsJSON } from "@excalidraw/excalidraw/data/json";

import type { BinaryFiles } from "@excalidraw/excalidraw/types";
import type { OrderedExcalidrawElement } from "@excalidraw/element/types";
import type { AppState } from "@excalidraw/excalidraw/types";

import { cloudApi } from "./cloudApi";
import { S3FileManager } from "./S3FileManager";

const SAVE_INTERVAL = 1200;

export class CloudData {
  private drawingId: string | null = null;
  private fileManager: S3FileManager;

  constructor() {
    this.fileManager = new S3FileManager(() => this.drawingId);
  }

  setDrawingId = (drawingId: string | null) => {
    this.drawingId = drawingId;
  };

  get fileStorage() {
    return this.fileManager;
  }

  isSavePaused = () => document.hidden;

  private _save = debounce(
    async (
      drawingId: string,
      elements: readonly OrderedExcalidrawElement[],
      appState: AppState,
      files: BinaryFiles,
      onFilesSaved: () => void,
    ) => {
      const content = JSON.parse(
        serializeAsJSON(elements, appState, files, "database"),
      );
      const version = (appState as { version?: number }).version;
      await cloudApi.putDrawingContent(drawingId, content, version);
      await this.fileManager.saveFiles({ elements, files });
      onFilesSaved();
    },
    SAVE_INTERVAL,
  );

  save = (
    elements: readonly OrderedExcalidrawElement[],
    appState: AppState,
    files: BinaryFiles,
    onFilesSaved: () => void,
  ) => {
    if (!this.drawingId) {
      return;
    }
    if (!this.isSavePaused()) {
      this._save(this.drawingId, elements, appState, files, onFilesSaved);
    }
  };

  flushSave = () => {
    this._save.flush();
  };
}
