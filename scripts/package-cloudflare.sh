#!/usr/bin/env bash
# Package the KageNote site for Cloudflare Pages.
# Usage: scripts/package-cloudflare.sh
# Output:
#   web/dist/               upload folder (Pages → Create → Direct Upload, or wrangler)
#   web/kagenote-site.zip   the same folder zipped, for drag-and-drop upload
# Deploy with Wrangler:  npx wrangler pages deploy web/dist --project-name kagenote
# Routes: /  /preview/  /privacy_policy/  (Pages redirects the slashless forms)
set -euo pipefail
SCRIPTS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HERE="$(dirname "$SCRIPTS")/web"
DIST="$HERE/dist"

"$SCRIPTS/sync-web.sh"

rm -rf "$DIST" "$HERE/kagenote-site.zip"
mkdir -p "$DIST"
cp "$HERE/index.html" "$HERE/privacy-policy.md" "$DIST/"
# Show the newest release version beside the download link, taken from the latest v<version> tag.
VERSION="$(git -C "$(dirname "$SCRIPTS")" describe --tags --abbrev=0 --match 'v*' 2>/dev/null | sed 's/^v//' || true)"
if [ -n "$VERSION" ]; then
  sed -i.bak "s|<span data-version></span>|<span data-version> (version $VERSION)</span>|" "$DIST/index.html"
  rm "$DIST/index.html.bak"
fi
cp -R "$HERE/preview" "$HERE/privacy_policy" "$HERE/src" "$HERE/shots" "$HERE/demo" "$DIST/"

# Cloudflare Pages response headers.
cat > "$DIST/_headers" <<'EOF'
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
  X-Frame-Options: DENY
  Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()

/src/fonts/*
  Cache-Control: public, max-age=31536000, immutable

/src/icons/*
  Cache-Control: public, max-age=604800

/shots/*
  Cache-Control: public, max-age=604800

/demo/*
  Cache-Control: public, max-age=604800

/privacy-policy.md
  Content-Type: text/markdown; charset=utf-8
EOF

# Friendly aliases.
cat > "$DIST/_redirects" <<'EOF'
/privacy           /privacy_policy/  301
/privacy-policy    /privacy_policy/  301
EOF

find "$DIST" -name '.DS_Store' -delete
(cd "$DIST" && zip -qr "$HERE/kagenote-site.zip" .)

echo "Cloudflare Pages package ready:"
echo "  Folder: $DIST"
echo "  Zip:    $HERE/kagenote-site.zip"
echo "Deploy:   npx wrangler pages deploy \"$DIST\" --project-name kagenote"
