import { MIME_TYPES } from "@excalidraw/common";

import type {
  BinaryFileData,
  BinaryFiles,
} from "@excalidraw/excalidraw/types";
import type { FileId, ExcalidrawElement } from "@excalidraw/element/types";

import { FileManager } from "./FileManager";
import { cloudApi } from "./cloudApi";

const dataUrlToBlob = (dataUrl: string) => {
  const [header, data] = dataUrl.split(",");
  const match = header.match(/data:(.*);base64/);
  const mimeType = match?.[1] || "application/octet-stream";
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
};

const blobToDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      resolve(reader.result as string);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

export class S3FileManager extends FileManager {
  private getDrawingId: () => string | null;

  constructor(getDrawingId: () => string | null) {
    super({
      getFiles: async (fileIds: FileId[]) => {
        const loadedFiles: BinaryFileData[] = [];
        const erroredFiles = new Map<FileId, true>();

        await Promise.all(
          fileIds.map(async (fileId) => {
            try {
              const { asset, downloadUrl } = await cloudApi.getAsset(fileId);
              const response = await fetch(downloadUrl);
              if (!response.ok) {
                throw new Error("Failed to download asset");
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
      saveFiles: async ({ addedFiles }) => {
        const savedFiles = new Map<FileId, BinaryFileData>();
        const erroredFiles = new Map<FileId, BinaryFileData>();

        await Promise.all(
          [...addedFiles].map(async ([fileId, fileData]) => {
            try {
              const blob = dataUrlToBlob(fileData.dataURL);
              const { uploadUrl } = await cloudApi.createAsset({
                assetId: fileId,
                drawingId: this.getDrawingId() || undefined,
                contentType: fileData.mimeType || blob.type,
                size: blob.size,
              });
              const uploadResponse = await fetch(uploadUrl, {
                method: "PUT",
                body: blob,
                headers: {
                  "content-type": fileData.mimeType || blob.type,
                },
              });
              if (!uploadResponse.ok) {
                throw new Error("Failed to upload asset");
              }
              savedFiles.set(fileId, fileData);
            } catch {
              erroredFiles.set(fileId, fileData);
            }
          }),
        );

        return { savedFiles, erroredFiles };
      },
    });
    this.getDrawingId = getDrawingId;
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

  shouldPreventUnload = (elements: readonly ExcalidrawElement[]) =>
    super.shouldPreventUnload(elements);
}
