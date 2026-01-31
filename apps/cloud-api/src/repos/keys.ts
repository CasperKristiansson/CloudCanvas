export const userPk = (userId: string) => `USER#${userId}`;
export const projectSk = (projectId: string) => `PROJECT#${projectId}`;
export const folderSk = (folderId: string) => `FOLDER#${folderId}`;
export const drawingSk = (drawingId: string) => `DRAWING#${drawingId}`;
export const assetSk = (assetId: string) => `ASSET#${assetId}`;
export const sharePk = (shareId: string) => `SHARE#${shareId}`;
export const shareSk = (type: string, id: string) => `TARGET#${type}#${id}`;

export const gsi1pk = (userId: string) => `USER#${userId}`;
export const gsi1sk = (updatedAt: string, drawingId: string) =>
  `UPDATED#${updatedAt}#${drawingId}`;

export const gsi2pk = (userId: string) => `USER#${userId}`;
export const gsi2sk = (tag: string, drawingId: string) =>
  `TAG#${tag}#${drawingId}`;

export const gsi3pk = (userId: string) => `SEARCH#${userId}`;
export const gsi3sk = (normalizedTitle: string, drawingId: string) =>
  `TITLE#${normalizedTitle}#${drawingId}`;
