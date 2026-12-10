#!/usr/bin/env bash
# Builds the release and copies the unpacked extension files to ~/Public/kage-note locally.
# With --remote, also rsyncs them to ~/Public/kage-note on the remote host over ssh.
#
#   scripts/deploy.sh [--remote] [--skip-build]
#
#   --remote      also copy to the remote host over ssh
#   --skip-build  skip build-release.sh (no version bump, no new zip)
set -euo pipefail

REMOTE=false
BUILD=true
for arg in "$@"; do
  case "$arg" in
    --remote) REMOTE=true ;;
    --skip-build) BUILD=false ;;
    *) printf 'Unknown option: %s\n' "$arg" >&2; exit 1 ;;
  esac
done

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
REMOTE_HOST="mirzas-macbook-air.tail211cb5.ts.net"
# Keep in sync with the zip contents in scripts/build-release.sh.
SOURCES=(src manifest.json README.md)
EXCLUDES=(--exclude '.DS_Store' --exclude 'src/icons/ico.png')

if "$BUILD"; then
  "$ROOT_DIR/scripts/build-release.sh"
fi

# Local copy.
LOCAL_DEST="$HOME/Public/kage-note"
mkdir -p "$LOCAL_DEST"
(cd "$ROOT_DIR" && rsync -a --delete "${EXCLUDES[@]}" "${SOURCES[@]}" "$LOCAL_DEST/")
printf 'Copied sources to %s\n' "$LOCAL_DEST"

# Remote copy (opt-in).
if "$REMOTE"; then
  ssh "$REMOTE_HOST" 'mkdir -p ~/Public/kage-note'
  (cd "$ROOT_DIR" && rsync -av --delete "${EXCLUDES[@]}" "${SOURCES[@]}" "$REMOTE_HOST:Public/kage-note/")
fi
