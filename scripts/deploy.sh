#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
AWS_PROFILE="${AWS_PROFILE:-Personal}"
TF_DIR="$ROOT_DIR/infra/terraform"
OUTPUT_JSON="$TF_DIR/terraform-output.json"

echo "Building cloud-api lambda bundle..."
yarn --cwd "$ROOT_DIR/apps/cloud-api" build:lambda

echo "Running Terraform apply..."
pushd "$TF_DIR" >/dev/null
terraform init
terraform workspace new dev >/dev/null 2>&1 || terraform workspace select dev
terraform apply -auto-approve
terraform output -json > "$OUTPUT_JSON"
popd >/dev/null

echo "Updating .env.production from Terraform outputs..."
node "$ROOT_DIR/scripts/update-env-production.mjs" "$OUTPUT_JSON"

echo "Building web app..."
yarn --cwd "$ROOT_DIR/excalidraw-app" build

echo "Deploying static site to S3 + CloudFront..."
node "$ROOT_DIR/scripts/deploy-static-site.mjs" "$OUTPUT_JSON" "$AWS_PROFILE"

echo "Deploy complete."
