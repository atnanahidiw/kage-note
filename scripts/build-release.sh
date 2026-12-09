#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -gt 0 ]; then
  printf 'Unknown option: %s\n' "$1" >&2
  exit 1
fi

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

BUILD_DATE="$(date +%Y%m%d%H%M)"
VERSION="1.1${BUILD_DATE:0:4}.2${BUILD_DATE:4:4}.3${BUILD_DATE:8:4}"

node - "$VERSION" <<'NODE'
const fs = require('node:fs');
const manifest = JSON.parse(fs.readFileSync('manifest.json', 'utf8'));
manifest.version = process.argv[2];
fs.writeFileSync('manifest.json', JSON.stringify(manifest, null, 2) + '\n');
NODE

# The zip lives in build/ and is committed, so GitHub serves it at
# https://github.com/atnanahidiw/kage-note/raw/main/build/kage-note.zip
mkdir -p build
TEMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TEMP_DIR"' EXIT
zip -qr "$TEMP_DIR/kage-note.zip" src manifest.json README.md -x '*.DS_Store' 'src/icons/ico.png'
mv "$TEMP_DIR/kage-note.zip" build/kage-note.zip
echo "Built build/kage-note.zip (version $VERSION)"
