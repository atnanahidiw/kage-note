#!/usr/bin/env bash
# Copy everything the site needs into web/, so web/ is a complete static site.
# Sources stay where they are; the copies are regenerated on every run (and are git-ignored).
#   web/src/             ← src/style.css, markdown.js, workspace-files.js, fonts/, icons/ (not ico.png)
#   web/shots/           ← webstore/screenshot-*.png
#   web/privacy-policy.md ← webstore/privacy-policy.md
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
HERE="$ROOT/web"

rm -rf "$HERE/src" "$HERE/shots"
mkdir -p "$HERE/src/icons" "$HERE/shots"
cp "$ROOT/src/style.css" "$ROOT/src/markdown.js" "$ROOT/src/workspace-files.js" "$HERE/src/"
cp -R "$ROOT/src/fonts" "$HERE/src/fonts"
cp "$ROOT"/src/icons/icon*.png "$HERE/src/icons/"
cp "$ROOT"/webstore/screenshot-*.png "$HERE/shots/"
cp "$ROOT/webstore/privacy-policy.md" "$HERE/privacy-policy.md"
echo "Synced site assets into $HERE"
