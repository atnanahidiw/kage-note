#!/usr/bin/env bash
# Serve the KageNote site on the local network: / homepage, /preview/ notes viewer, /privacy_policy/ policy.
# Usage: scripts/serve-web.sh [port]   (default 47821; if busy, the next free port is used)
set -euo pipefail
PORT="${1:-47821}"
SCRIPTS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HERE="$(dirname "$SCRIPTS")/web"

# Copy the shared assets into web/ (see sync-web.sh), then serve web/ as is.
"$SCRIPTS/sync-web.sh"
cd "$HERE"

in_use() { lsof -nP -iTCP:"$1" -sTCP:LISTEN >/dev/null 2>&1; }
for _ in $(seq 1 50); do
  in_use "$PORT" || break
  echo "Port $PORT is in use, trying $((PORT + 1))…"
  PORT=$((PORT + 1))
done
in_use "$PORT" && { echo "No free port found." >&2; exit 1; }

IP="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)"
echo "KageNote site (/, /preview/, /privacy_policy/)"
echo "  This Mac: http://localhost:${PORT}"
[ -n "$IP" ] && echo "  Other devices (same Wi-Fi): http://${IP}:${PORT}/preview/"
echo "Press Ctrl+C to stop."
python3 -m http.server "$PORT" --bind 0.0.0.0
