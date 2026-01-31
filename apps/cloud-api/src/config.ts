export type CloudApiConfig = {
  tableName: string;
  drawingsBucket: string;
  assetsBucket: string;
  region: string;
  cognitoUserPoolId?: string;
  cognitoClientId?: string;
  trashRetentionDays?: number;
};

const requireEnv = (key: string): string => {
  const value = process.env[key];
  if (!value) {
    throw new Error(`Missing required env: ${key}`);
  }
  return value;
};

const optionalNumber = (key: string): number | undefined => {
  const raw = process.env[key];
  if (!raw) {
    return undefined;
  }
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) {
    return undefined;
  }
  return value;
};

export const loadConfig = (): CloudApiConfig => ({
  tableName: requireEnv("DYNAMODB_TABLE"),
  drawingsBucket: requireEnv("DRAWINGS_BUCKET"),
  assetsBucket: requireEnv("ASSETS_BUCKET"),
  region:
    process.env.AWS_REGION ||
    process.env.AWS_DEFAULT_REGION ||
    "eu-north-1",
  cognitoUserPoolId: process.env.COGNITO_USER_POOL_ID,
  cognitoClientId: process.env.COGNITO_CLIENT_ID,
  trashRetentionDays: optionalNumber("TRASH_RETENTION_DAYS"),
});
