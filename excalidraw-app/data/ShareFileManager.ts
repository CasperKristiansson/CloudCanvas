import { MIME_TYPES } from "@excalidraw/common";

import type {
  BinaryFileData,
  BinaryFiles,
} from "@excalidraw/excalidraw/types";
import type { FileId, ExcalidrawElement } from "@excalidraw/element/types";

import { FileManager } from "./FileManager";
import { cloudApi } from "./cloudApi";

const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      resolve(reader.result as string);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export class ShareFileManager extends FileManager {
  private getShareId: () => string | null;

  constructor(getShareId: () => string | null) {
    super({
      getFiles: async (fileIds: FileId[]) => {
        const shareId = getShareId();
        if (!shareId || fileIds.length === 0) {
          return { loadedFiles: [], erroredFiles: new Map() };
        }

        const loadedFiles: BinaryFileData[] = [];
        const erroredFiles = new Map<FileId, true>();

        await Promise.all(
          fileIds.map(async (fileId) => {
            try {
              const { asset, downloadUrl } = await cloudApi.getShareAsset(
                shareId,
                fileId,
              );
              const response = await fetch(downloadUrl);
              if (!response.ok) {
                throw new Error("Failed to download shared asset");
              }
              const blob = await response.blob();
              const dataURL = await blobToDataUrl(blob);
              loadedFiles.push({
                id: fileId,
                dataURL,
                mimeType: asset.contentType || blob.type || MIME_TYPES.png,
                created: Date.now(),
                lastRetrieved: Date.now(),
              });
            } catch {
              erroredFiles.set(fileId, true);
            }
          }),
        );

        return { loadedFiles, erroredFiles };
      },
      saveFiles: async () => ({
        savedFiles: new Map<FileId, BinaryFileData>(),
        erroredFiles: new Map<FileId, BinaryFileData>(),
      }),
    });

    this.getShareId = getShareId;
  }

  clearObsoleteFiles = async (_opts?: { currentFileIds: FileId[] }) => {};

  reset() {
    super.reset();
  }

  async primeFiles(files: BinaryFiles) {
    const erroredFiles = new Map<FileId, true>();
    const loadedFiles: BinaryFileData[] = [];
    Object.values(files).forEach((file) => {
      if (file) {
        loadedFiles.push(file);
      }
    });
    return { loadedFiles, erroredFiles };
  }

  shouldPreventUnload = (_elements: readonly ExcalidrawElement[]) => false;
}
