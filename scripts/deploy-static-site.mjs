import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { execSync } from "child_process";

const outputPath = process.argv[2];
const profile = process.argv[3] || "Personal";

if (!outputPath) {
  console.error(
    "Usage: node scripts/deploy-static-site.mjs <output.json> [aws-profile]",
  );
  process.exit(1);
}

const outputs = JSON.parse(fs.readFileSync(outputPath, "utf8"));
const bucket = outputs.static_site_bucket?.value;
const distributionId = outputs.cloudfront_distribution_id?.value;

if (!bucket || !distributionId) {
  console.error("Missing terraform outputs for static site deployment");
  process.exit(1);
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");
const buildDir = path.join(rootDir, "excalidraw-app", "build");

const env = { ...process.env, AWS_PROFILE: profile };

execSync(`aws s3 sync "${buildDir}" "s3://${bucket}" --delete`, {
  stdio: "inherit",
  env,
});
execSync(
  `aws cloudfront create-invalidation --distribution-id "${distributionId}" --paths "/*"`,
  { stdio: "inherit", env },
);
