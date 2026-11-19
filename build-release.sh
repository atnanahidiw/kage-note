#!/usr/bin/env bash
set -euo pipefail

COPY_SOURCES=false
for arg in "$@"; do
  case "$arg" in
    --copysources) COPY_SOURCES=true ;;
    *) printf 'Unknown option: %s\n' "$arg" >&2; exit 1 ;;
  esac
done

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

BUILD_DATE="$(date +%Y%m%d%H%M)"
VERSION="1.1${BUILD_DATE:0:4}.2${BUILD_DATE:4:4}.3${BUILD_DATE:8:4}"

node - "$VERSION" <<'NODE'
const fs = require('node:fs');
const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
manifest.version = process.argv[2];
fs.writeFileSync('manifest.json', JSON.stringify(manifest, null, 2) + '\n');
NODE

TEMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TEMP_DIR"' EXIT
zip -r "$TEMP_DIR/kage-note.zip" src manifest.json README.md
mv "$TEMP_DIR/kage-note.zip" kage-note.zip

if "$COPY_SOURCES"; then
  DEST_DIR="/Users/atnanahidiw/Public/kage-note"
  mkdir -p "$DEST_DIR"
  cp -R src manifest.json README.md "$DEST_DIR/"
fi
