#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

MESSAGE=""
DEPLOY=false
SKIP_TYPECHECK=false
SKIP_COMMIT=false
BRANCH=""

usage() {
  cat <<'EOF'
Usage:
  bash scripts/cloudcanvas-update.sh -m "commit message" [options]

Options:
  -m, --message <msg>   Commit message (required unless --skip-commit)
  -b, --branch <name>   Branch to push (default: current branch)
      --deploy          Run deploy script after successful push
      --skip-typecheck  Skip yarn test:typecheck
      --skip-commit     Skip git add/commit and only push current branch
  -h, --help            Show this help
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    -m|--message)
      MESSAGE="${2:-}"
      shift 2
      ;;
    -b|--branch)
      BRANCH="${2:-}"
      shift 2
      ;;
    --deploy)
      DEPLOY=true
      shift
      ;;
    --skip-typecheck)
      SKIP_TYPECHECK=true
      shift
      ;;
    --skip-commit)
      SKIP_COMMIT=true
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown argument: $1" >&2
      usage
      exit 1
      ;;
  esac
done

if [[ -z "$BRANCH" ]]; then
  BRANCH="$(git -C "$ROOT_DIR" rev-parse --abbrev-ref HEAD)"
fi

if [[ "$BRANCH" == "HEAD" ]]; then
  echo "Detached HEAD is not supported. Checkout a branch first." >&2
  exit 1
fi

if [[ "$SKIP_COMMIT" == false && -z "$MESSAGE" ]]; then
  echo "Commit message is required unless --skip-commit is used." >&2
  exit 1
fi

if [[ "$SKIP_TYPECHECK" == false ]]; then
  echo "Running typecheck..."
  yarn --cwd "$ROOT_DIR" test:typecheck
fi

if [[ "$SKIP_COMMIT" == false ]]; then
  if [[ -n "$(git -C "$ROOT_DIR" status --porcelain)" ]]; then
    echo "Staging all changes..."
    git -C "$ROOT_DIR" add -A
    echo "Committing..."
    git -C "$ROOT_DIR" commit -m "$MESSAGE"
  else
    echo "No local changes to commit."
  fi
fi

echo "Pushing branch '$BRANCH' to origin..."
git -C "$ROOT_DIR" push origin "$BRANCH"

if [[ "$DEPLOY" == true ]]; then
  echo "Running deploy..."
  bash "$ROOT_DIR/scripts/deploy.sh"
fi

echo "Done."
