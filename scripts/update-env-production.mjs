import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const outputPath = process.argv[2];
if (!outputPath) {
  console.error("Usage: node scripts/update-env-production.mjs <output.json>");
  process.exit(1);
}

const outputs = JSON.parse(fs.readFileSync(outputPath, "utf8"));

const appUrl = outputs.app_url?.value;
const apiBaseUrl = outputs.api_base_url?.value;
const cognitoDomain = outputs.cognito_domain?.value;
const cognitoClientId = outputs.cognito_user_pool_client_id?.value;

if (!appUrl || !apiBaseUrl || !cognitoDomain || !cognitoClientId) {
  console.error("Missing terraform outputs needed for .env.production");
  process.exit(1);
}

const normalizedAppUrl = appUrl.replace(/\/$/, "");
const redirectUri = `${normalizedAppUrl}/auth/callback`;
const logoutUri = `${normalizedAppUrl}/`;

const updates = {
  VITE_CLOUD_API_BASE_URL: apiBaseUrl,
  VITE_COGNITO_DOMAIN: cognitoDomain,
  VITE_COGNITO_CLIENT_ID: cognitoClientId,
  VITE_COGNITO_REDIRECT_URI: redirectUri,
  VITE_COGNITO_LOGOUT_URI: logoutUri,
};

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const envPath = path.join(rootDir, ".env.production");

const existing = fs.readFileSync(envPath, "utf8").split("\n");
const seen = new Set();

const updated = existing.map((line) => {
  const match = line.match(/^([A-Z0-9_]+)=/);
  if (!match) {
    return line;
  }
  const key = match[1];
  if (Object.prototype.hasOwnProperty.call(updates, key)) {
    seen.add(key);
    return `${key}=${updates[key]}`;
  }
  return line;
});

for (const [key, value] of Object.entries(updates)) {
  if (!seen.has(key)) {
    updated.push(`${key}=${value}`);
  }
}

fs.writeFileSync(envPath, updated.join("\n"));
