# Product Spec — Cloud Excalidraw Fork (AWS Redesign)

## Summary
Build a hosted Excalidraw-based app that keeps the editor UI ~99% identical, replaces all Excalidraw+ upsell with our own Google-auth + AWS-backed cloud storage, and adds projects/folders/tags/search with autosave. No offline mode. Collaboration is desirable but optional if it significantly increases complexity.

## Goals
- Google-only login.
- Per-user workspace with Projects → Folders (nested) → Drawings.
- Cloud persistence (drawings + image assets) with autosave matching existing interval.
- Share links for files and folders (read-only, optional collaboration support).
- Remove all Excalidraw+ CTAs and social links (Discord, etc.); keep GitHub but link to our repo.
- One environment (no staging), AWS hosted, eu-north-1.
- Full test coverage using existing test frameworks (unit + integration + e2e).

## Non-goals (initial)
- Teams/orgs, roles beyond owner and read-only share.
- Billing / subscriptions.
- Complex permissions.

## UX / IA
### Logged-out landing
- Required sign-in.
- Branded login screen with a central Google button.
- Surrounding visual storytelling: brand name, tagline, art style previews, subtle animated or static collage of Excalidraw-esque sketches.
- Minimal UI; fast load.

### Core layout
- Left sidebar: Projects/Folders tree.
- Modal for creating/renaming/deleting projects/folders and managing tags.
- Keep current import/export, but position as secondary to cloud.

### Remove/replace
- Remove all references to Excalidraw+ upsell/paywalls.
- Remove Discord/social links; keep GitHub linking to our repository.

## Functional Requirements
### Auth
- Google OAuth only.
- Cognito hosted UI or custom UI with Cognito integration.
- No multi-device session management needed.

### Workspace
- Projects
- Nested folders (unlimited depth, soft limits for safety).
- Drawings saved in cloud with autosave.
- Tags/labels and search across user scope.
- Trash with restore.

### Sharing
- Read-only share links for files and folders.
- Access via public tokenized URL (no login required to view if link is shared).
- Optional: enable live collaboration for shared files if feasible with Excalidraw collab server or a lightweight alternative.

## Data Model (DynamoDB)
Single-table design for scalability and simplicity.

### Table: `cloudcanvas_cloud`
Partition key: `pk` (string)
Sort key: `sk` (string)

Entities:
- User profile
  - pk: `USER#<userId>`
  - sk: `PROFILE`
- Project
  - pk: `USER#<userId>`
  - sk: `PROJECT#<projectId>`
- Folder
  - pk: `USER#<userId>`
  - sk: `FOLDER#<folderId>`
  - Attributes: `parentId`, `projectId`, `path`, `depth`
- Drawing
  - pk: `USER#<userId>`
  - sk: `DRAWING#<drawingId>`
  - Attributes: `projectId`, `folderId`, `title`, `tags`, `updatedAt`, `trashedAt?`, `s3Key`, `version`, `collabRoomId?`
- Share link
  - pk: `SHARE#<shareId>`
  - sk: `TARGET#<entityType>#<entityId>`
  - Attributes: `userId`, `permissions=READ`, `expiresAt?`

### Secondary Indexes
- GSI1: `gsi1pk` = `USER#<userId>` and `gsi1sk` = `UPDATED#<updatedAt>#<drawingId>` for recent items.
- GSI2: `gsi2pk` = `USER#<userId>` and `gsi2sk` = `TAG#<tag>#<drawingId>` for tag filtering.
- GSI3: `gsi3pk` = `SEARCH#<userId>` and `gsi3sk` = `TITLE#<normalizedTitle>#<drawingId>` for prefix search.

Search scope: per user. Use prefix search on normalized title; add tag filters. No full-text search initially.

## Storage (S3)
- Bucket for drawings JSON (and thumbnails if needed): `cloudcanvas-drawings`.
- Bucket for image assets: `cloudcanvas-assets`.
- Objects are keyed by `userId/drawingId/...` and are private. Access via signed URLs.

## Limits & Safety (DDOS/abuse protection)
Proposed default limits (adjustable via config):
- Max drawings per user: 2,000
- Max folders per user: 5,000
- Max projects per user: 50
- Max drawing JSON size: 5 MB
- Max image asset size: 15 MB per asset
- Total storage per user: 2 GB
- Rate limits:
  - Authenticated API: 120 req/min/user
  - Public share views: 60 req/min/IP
  - Uploads: 10 uploads/min/user

Limits should be enforced at API layer and surfaced clearly in UI.

## API Design (TypeScript backend)
Prefer REST for simplicity; GraphQL is not required.

Base: `/api`

Auth:
- `GET /auth/login` → redirect to Cognito (if hosted UI)
- `GET /auth/callback` → session cookie
- `POST /auth/logout`

Workspace:
- `GET /projects`
- `POST /projects`
- `PATCH /projects/:id`
- `DELETE /projects/:id`

- `GET /folders?projectId=...&parentId=...`
- `POST /folders`
- `PATCH /folders/:id`
- `DELETE /folders/:id`

- `GET /drawings?projectId=...&folderId=...&tag=...&q=...`
- `POST /drawings` (create, returns S3 upload URL if needed)
- `GET /drawings/:id`
- `PATCH /drawings/:id` (metadata)
- `PUT /drawings/:id/content` (autosave content)
- `DELETE /drawings/:id` (moves to trash)

Trash:
- `GET /trash`
- `POST /trash/:id/restore`
- `DELETE /trash/:id` (permanent)

Sharing:
- `POST /share` (target type + id)
- `DELETE /share/:shareId`
- `GET /share/:shareId` (read-only view)

Assets:
- `POST /assets` (returns signed upload URL)
- `GET /assets/:id` (signed download URL)

## Autosave
- Preserve existing Excalidraw autosave interval.
- Save path: `/drawings/:id/content` for JSON data, and assets via `/assets`.
- Conflict handling: simple last-write-wins, include `updatedAt` and `version` in payload.

## Collaboration (optional)
- If feasible, reuse Excalidraw collab server or deploy a minimal WS server.
- If complexity is too high, defer to Phase 2 and ship read-only sharing first.

## Security
- Use Cognito for identity; store userId in JWT claims.
- API requests authenticated via session cookie or JWT.
- Enforce ownership checks on every resource.
- Share links are unguessable (UUIDv4 or ULID). Optional expiry.

## Infrastructure
- AWS Region: eu-north-1
- Services:
  - Cognito (Google auth)
  - DynamoDB (single-table)
  - S3 (drawings + assets)
  - API: AWS Lambda + API Gateway, or ECS if preferred (pick based on existing infra patterns)
  - CloudFront for static frontend
- Terraform required. Reference `../finance-tracker` for patterns.

## Testing
Use existing repo tooling.
- Unit: data model + API handlers + auth guards.
- Integration: DynamoDB + S3 operations.
- E2E: login, create project/folder/drawing, autosave, reload, restore from trash, share link view.

## Migration / Compatibility
- No migration from Excalidraw+.
- Keep import/export compatible with Excalidraw JSON files.

## Phasing
### Phase 1 (MVP)
- Google auth, projects/folders/drawings, autosave, import/export, search by title/tags, trash, remove all Plus CTAs.
- Read-only share links (no collaboration).

### Phase 2 (optional)
- Live collaboration for shared drawings.
- Folder share links.
- Thumbnails / previews.

## Open Questions
- Do we want share link expiration by default?
- Which backend runtime is preferred (Lambda vs ECS) given existing infra patterns?
- Should we allow public users to view shared drawings without rate-limit friction?
