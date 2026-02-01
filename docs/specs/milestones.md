# Milestones — Cloud Excalidraw Fork (AWS Redesign)

Note: Deploy as a static website only (no SSR). Frontend must be served via S3 + CloudFront with a custom domain.

## Milestone 1 — De-Plus, rebrand, and offline cleanup
- [x] Milestone 1 — All Excalidraw+ CTAs/links/redirects removed, no plus UI remains, offline/PWA is disabled.
- [x] M1.1 Remove Excalidraw+ auto-redirect in `excalidraw-app/index.html`.
- [x] M1.2 Delete/replace Excalidraw+ export flow: `excalidraw-app/components/ExportToExcalidrawPlus.tsx`, `excalidraw-app/ExcalidrawPlusIframeExport.tsx`, and remove usage in `excalidraw-app/App.tsx`.
- [x] M1.3 Remove promo banners and plus links: `excalidraw-app/components/ExcalidrawPlusPromoBanner.tsx`, `excalidraw-app/components/AppSidebar.tsx`, `excalidraw-app/components/AppWelcomeScreen.tsx`, `excalidraw-app/components/AppMainMenu.tsx`.
- [x] M1.4 Replace social links to keep GitHub only: update `excalidraw-app/components/AppMainMenu.tsx` and `packages/excalidraw/components/HelpDialog.tsx`.
- [x] M1.5 Remove plus cookies and auth flags: delete `COOKIES.AUTH_STATE_COOKIE` and `isExcalidrawPlusSignedUser` from `excalidraw-app/app_constants.ts` and usages.
- [x] M1.6 Remove plus upsell copy in AI UI: update `excalidraw-app/components/AI.tsx`.
- [x] M1.7 Remove plus promo assets from `public/oss_promo_*` and update any CSS refs.
- [x] M1.8 Disable PWA/offline: remove `registerSW()` in `excalidraw-app/index.tsx` and disable `VitePWA` in `excalidraw-app/vite.config.mts` by default.
- [x] M1.9 Cleanup i18n keys for Excalidraw+ in `packages/excalidraw/locales/*.json` and update snapshots in `packages/excalidraw/tests/*` and `excalidraw-app/tests/*`.

## Milestone 2 — AWS infrastructure (Terraform, eu-north-1)
- [x] Milestone 2 — Terraform provisions Cognito, DynamoDB, S3, API, and CloudFront, with outputs wired to app envs.
- [x] M2.1 Create `infra/terraform/` and mirror conventions from `../finance-tracker` (state backend, providers, vars).
- [x] M2.2 Provision DynamoDB table `cloudcanvas_cloud` with PK/SK + GSIs for updatedAt, tags, and title prefix search.
- [x] M2.3 Provision S3 buckets for drawings JSON and image assets with private access + lifecycle rules.
- [x] M2.4 Provision Cognito user pool + Google IdP + hosted UI domain, output `COGNITO_DOMAIN`, `USER_POOL_ID`, `CLIENT_ID`.
- [x] M2.5 Provision API Gateway + Lambda (or ECS) with IAM roles granting DynamoDB/S3 access; output `API_BASE_URL`.
- [x] M2.6 Provision static hosting (S3 + CloudFront + ACM) for the web app and output `APP_URL`.
- [x] M2.7 Add `infra/README.md` describing apply/destroy steps and required env outputs.

## Milestone 3 — Cloud API (TypeScript backend)
- [x] Milestone 3 — Authenticated REST API for projects/folders/drawings/assets/shares, backed by DynamoDB + S3.
- [x] M3.1 Create `apps/cloud-api/` (or `server/`) with TS build + lint scripts, and deploy entrypoint for Lambda/ECS.
- [x] M3.2 Implement Cognito JWT verification middleware with JWK caching and userId injection.
- [x] M3.3 Implement DynamoDB repository layer in `apps/cloud-api/src/repos/` for projects, folders, drawings, tags, trash.
- [x] M3.4 Implement CRUD endpoints: `/projects`, `/folders`, `/drawings` with ownership checks and validation.
- [x] M3.5 Implement drawing content endpoints `/drawings/:id/content` (PUT/GET) storing JSON in S3 + metadata in DynamoDB.
- [x] M3.6 Implement asset endpoints: `POST /assets` returns presigned upload URL; `GET /assets/:id` returns presigned download URL.
- [x] M3.7 Implement share endpoints: `POST /share`, `GET /share/:id`, `DELETE /share/:id` supporting read-only access.
- [x] M3.8 Add request validation (zod) and error envelope standardization.
- [x] M3.9 Add unit tests for repo + handlers using `vitest`.

## Milestone 4 — Google auth + branded login UI
- [x] Milestone 4 — Login is required; users authenticate with Google via Cognito before using the editor.
- [x] M4.1 Add `excalidraw-app/auth/` with Cognito Hosted UI login, callback handling, token storage, and logout.
- [x] M4.2 Implement branded login screen `excalidraw-app/components/LoginScreen.tsx` + `LoginScreen.scss` with Google button.
- [x] M4.3 Gate `excalidraw-app/App.tsx`: render login screen when unauthenticated (except share view).
- [x] M4.4 Add logout item + user display in `excalidraw-app/components/AppMainMenu.tsx` or sidebar header.
- [x] M4.5 Replace `.env.*` values: add AWS/Cognito/API envs and remove Firebase/Plus envs.

## Milestone 5 — Workspace UI + cloud persistence
- [x] Milestone 5 — Projects/folders/drawings are first-class, autosaved to AWS with image assets stored in S3.
- [x] M5.1 Add API client `excalidraw-app/data/cloudApi.ts` with typed calls and error handling.
- [x] M5.2 Add workspace state in `excalidraw-app/state/workspace.ts` (projects, folders, drawings, selection, loading).
- [x] M5.3 Replace `excalidraw-app/components/AppSidebar.tsx` with `ProjectSidebar` showing project tree + actions.
- [x] M5.4 Add modals in `excalidraw-app/components/workspace/` for create/rename/delete project/folder and drawing rename.
- [x] M5.5 Replace local scene bootstrap in `initializeScene` (App.tsx) with cloud load of active drawing.
- [x] M5.6 Replace `LocalData.save()` in `App.tsx` with `CloudData.save()` calling `/drawings/:id/content` on autosave.
- [x] M5.7 Replace `LocalData.fileStorage` with S3-backed file manager using presigned URLs (new `excalidraw-app/data/S3FileManager.ts`).
- [x] M5.8 Disable local tab sync and local autosave data where it conflicts: `excalidraw-app/data/LocalData.ts`, `excalidraw-app/data/tabSync.ts`.
- [x] M5.9 Ensure import/export flows still work and create cloud drawings on import.

## Milestone 6 — Tags, search, and trash
- [x] Milestone 6 — Tags/search/trash fully functional across user workspace.
- [x] M6.1 Add tag editor UI (sidebar or properties panel) and persist via `/drawings/:id` PATCH.
- [x] M6.2 Add search UI that queries `/drawings?q=...` and supports tag filters.
- [x] M6.3 Add trash view + restore + hard delete UI; wire to `/trash` endpoints.
- [x] M6.4 Add backend retention policy option (e.g., 7 days) for trashed drawings.

## Milestone 7 — Share links + optional collaboration
- [x] Milestone 7 — Read-only share links for drawings/folders; collaboration decision executed.
- [x] M7.1 Replace `exportToBackend` usage in `excalidraw-app/share/ShareDialog.tsx` with `/share` API.
- [x] M7.2 Add share route handling in `initializeScene` (App.tsx) for `?share=` or `#share=`.
- [x] M7.3 Enforce read-only mode for share view (`appState.viewModeEnabled`, hide save controls/sidebar actions).
- [x] M7.4 Add folder share list view (read-only) and drawing open flow.
- [x] M7.5 Decide collaboration: either remove `excalidraw-app/collab/*` usage and hide triggers, or stand up a WS server and replace Firebase storage.

## Milestone 8 — Testing + release readiness
- [x] Milestone 8 — Full automated coverage (unit + integration + e2e) and deployable AWS release.
- [x] M8.1 Update snapshots and UI tests for removed Excalidraw+ features.
- [x] M8.2 Add API integration tests using DynamoDB Local or Localstack (projects/folders/drawings/assets/shares).
- [x] M8.3 Add e2e flows for login → create project/folder/drawing → autosave → reload → restore → share.

## Milestone 9 — Deploy backend + website
- [ ] Milestone 9 — Backend API and static web app deployed to AWS with production configs.
- [ ] M9.1 Deploy `apps/cloud-api/` to AWS (Lambda/ECS) using Terraform outputs and set required env vars.
- [ ] M9.2 Build and deploy `excalidraw-app/` to S3 + CloudFront with the custom domain.
- [ ] M9.3 Verify production smoke test: login → open drawing → autosave → share link.
