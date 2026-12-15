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

# build/kage-note.zip is the upload for the stores. The public download is the GitHub release that
# .github/workflows/release.yml publishes when a v<version> tag is pushed:
# https://github.com/atnanahidiw/kage-note/releases/latest/download/kage-note.zip
# Keep the zip contents in sync with that workflow.
mkdir -p build
TEMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TEMP_DIR"' EXIT
zip -qr "$TEMP_DIR/kage-note.zip" src manifest.json README.md -x '*.DS_Store' 'src/icons/ico.png'
mv "$TEMP_DIR/kage-note.zip" build/kage-note.zip
echo "Built build/kage-note.zip (version $VERSION)"
echo "To publish: commit and push your changes (leave manifest.json's version as the placeholder), then"
echo "  git tag v$VERSION && git push origin v$VERSION"
