# AGENTS.md

## Project Context
This repo is a fork of Excalidraw. We are building a hosted, AWS‑backed version that keeps the editor UI ~99% identical while replacing all Excalidraw+ upsell/promo with our own Google login and cloud storage.

## Product Goals (Short)
- Google-only auth (Cognito).
- Cloud workspace with Projects → nested Folders → Drawings.
- Autosave to AWS (DynamoDB + S3).
- Share links (read-only) and optional collaboration if feasible.
- Remove all Excalidraw+ CTAs and non-essential social links (Discord, etc.).
- One environment, AWS eu-north-1, Terraform for infra.

## Repo Structure
- `packages/excalidraw/` — Core editor library (`@excalidraw/excalidraw`).
- `excalidraw-app/` — The web app UI we will customize.
- `packages/` — Internal packages (`@excalidraw/common`, `@excalidraw/element`, etc.).
- `examples/` — Example integrations.

## Development Workflow
1. Editor changes go in `packages/*`.
2. App-specific changes go in `excalidraw-app/`.
3. Keep UI consistent with upstream Excalidraw where possible.

## Commands
```bash
yarn test:typecheck  # TypeScript type checking
yarn test:update     # Run all tests (with snapshot updates)
yarn fix             # Auto-fix formatting and linting issues
```

## Notes
- Import/export must remain supported.
- Offline mode is not required.
- Prefer minimal UI additions; avoid dashboard bloat.
- Use Node 20.20.0 via nvm when running tests (`nvm use 20`).
- Git remotes: `origin` = our fork, `upstream` = original Excalidraw. We’ve added our own cloud/auth/storage layer for this project, and we want to keep changes easy to rebase so we can periodically pull the latest upstream code.
