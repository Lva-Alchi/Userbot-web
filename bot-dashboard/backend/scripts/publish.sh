#!/usr/bin/env sh
# Commit everything and push to your GitHub repo.
#
# Usage:
#   ./scripts/publish.sh git@github.com:you/bot-dashboard.git "feat: initial commit"
#
# Run from anywhere; the script always operates on the bot-dashboard root.
set -eu

REPO_URL="${1:-}"
MESSAGE="${2:-chore: sync bot dashboard}"

if [ -z "$REPO_URL" ]; then
  echo "usage: $0 <git-remote-url> [commit message]" >&2
  exit 1
fi

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [ ! -d .git ]; then
  echo "==> initializing repository"
  git init -b main
fi

if git remote get-url origin >/dev/null 2>&1; then
  git remote set-url origin "$REPO_URL"
else
  git remote add origin "$REPO_URL"
fi

echo "==> staging files (secrets are ignored by .gitignore)"
git add -A

if git diff --cached --quiet; then
  echo "==> nothing to commit"
else
  git commit -m "$MESSAGE"
fi

echo "==> pushing to $REPO_URL"
git push -u origin HEAD

echo "==> done"
