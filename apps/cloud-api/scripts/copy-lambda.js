const fs = require("fs");
const path = require("path");

const distDir = path.resolve(__dirname, "..", "dist");
const lambdaDistDir = path.resolve(
  __dirname,
  "..",
  "..",
  "..",
  "infra",
  "terraform",
  "resources",
  "lambda",
  "dist",
);

if (!fs.existsSync(distDir)) {
  throw new Error("Build output not found. Run `yarn build` first.");
}

fs.rmSync(lambdaDistDir, { recursive: true, force: true });
fs.mkdirSync(lambdaDistDir, { recursive: true });
fs.cpSync(distDir, lambdaDistDir, { recursive: true });

// eslint-disable-next-line no-console
console.log(`Copied lambda bundle to ${lambdaDistDir}`);
