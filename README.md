![CloudCanvas Banner](./.github/assets/cloudcanvas-banner.jpg)

# CloudCanvas

CloudCanvas is a product fork of [Excalidraw](https://github.com/excalidraw/excalidraw) focused on hosted, AWS-backed whiteboarding with Google-only authentication and cloud-first persistence.

This repository keeps Excalidraw's editor experience as close as possible to upstream while replacing Excalidraw+ upsell and app-level branding with CloudCanvas functionality.

## Fork Attribution

- Upstream project: Excalidraw (MIT license)
- Fork strategy: keep editor internals near-upstream, apply app and cloud changes in isolated layers where possible
- Goal: make upstream rebases practical while shipping CloudCanvas-specific product features

## What CloudCanvas Adds On Top Of Excalidraw

- Cloud identity and auth:
  - Google login through Cognito
- AWS cloud backend:
  - API Gateway + Lambda for API
  - DynamoDB for metadata
  - S3 for drawing content/assets
- Cloud workspace model:
  - Projects, folders, drawings
  - Cloud autosave for active drawings
- Sharing features:
  - Share links for drawing/project targets
  - Share management panel (list, copy, expiry update, revoke)
- Workspace UX upgrades:
  - Favorites (pin/unpin)
  - Recent files section
  - Dockable left workspace sidebar with close/pin controls
- Product customization:
  - CloudCanvas branding in app surfaces
  - Excalidraw+ CTA/promo removals
  - Toolbar cleanup (removed Text-to-diagram / Wireframe-to-code menu entries)

## Repository Structure

- `excalidraw-app/` - CloudCanvas web app (UI, auth wiring, workspace)
- `apps/cloud-api/` - Cloud API (Lambda-target backend)
- `packages/` - Excalidraw editor and internal packages
- `infra/terraform/` - AWS infrastructure as code
- `scripts/` - deployment and project automation scripts

## Prerequisites

- Node `20.20.0` (recommended for this repo)
- Yarn `1.22.x`
- AWS CLI configured (`Personal` profile by default in infra)
- Terraform `>= 1.3`

## Local Development

Install dependencies:

```bash
yarn install
```

Run app locally:

```bash
yarn start
```

Typecheck:

```bash
yarn test:typecheck
```

Cloud API tests:

```bash
yarn --cwd apps/cloud-api test
```

Workspace e2e:

```bash
yarn test:e2e excalidraw-app/e2e/workspace.spec.ts
```

## Deployment

### First-Time Infra Bootstrap Notes

Terraform backend uses:

- S3 bucket: `cloudcanvas-terraform-state-bucket-dev`
- DynamoDB lock table: `cloudcanvas-terraform-state-lock-dev`

These must exist before first `terraform init` against this backend.

Create and fill:

```bash
cp infra/terraform/terraform.tfvars.example infra/terraform/terraform.tfvars
```

Required values include:

- `account_id`
- `root_domain_name`
- `google_oauth_client_id`
- `google_oauth_client_secret`
- `frontend_callback_urls`
- `frontend_logout_urls`
- `cors_allowed_origins`

### Standard Deploy

One command deploy (build lambda, terraform apply, sync `.env.production`, build app, upload to S3, CloudFront invalidate):

```bash
yarn deploy
```

Equivalent script:

```bash
bash scripts/deploy.sh
```

## Easy Remote Update Workflow (Commit + Push + Optional Deploy)

CloudCanvas includes a helper to quickly publish new changes:

```bash
yarn cloudcanvas:update -m "feat: your change"
```

With deploy after push:

```bash
yarn cloudcanvas:update -m "feat: your change" --deploy
```

Useful options:

- `--skip-typecheck` to skip typecheck in emergency hotfix flows
- `--skip-commit` to only push existing commits
- `-b <branch>` to push a specific branch

Script path:

- `scripts/cloudcanvas-update.sh`

## Keeping Up With Upstream Excalidraw

Typical sync flow:

```bash
git fetch upstream
git checkout main
git rebase upstream/master
# or upstream/main, depending on upstream default branch
git push origin main
```

Then rebase feature branches onto updated `main`.

## License

This repository is distributed under the upstream MIT license terms.
See `LICENSE`.
