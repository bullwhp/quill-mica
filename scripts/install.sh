#!/bin/bash
# Copies the extension into Quill, pointed at the Mica server you connected there.
#
# Quill gives a server you add yourself a generated id (custom_mcp_<name>_<suffix>), and hides an extension whose
# server id it doesn't know. So this reads the id from the types Quill wrote when Mica was connected, and puts it
# in the installed copy. The source keeps the plain name "mica".
#
# Usage: scripts/install.sh [extensions folder]
# With more than one Mica server connected, name one: MICA_SERVER=<id> scripts/install.sh
set -euo pipefail
trap 'echo "The installer stopped unexpectedly at line $LINENO. Please report this."' ERR
cd "$(dirname "$0")/.."
. scripts/server.sh
stop() { echo "$1"; echo "Nothing was installed."; exit 1; }

ROOT="${1:-$HOME/Library/Application Support/Quill/extensions}"
[ -d "$ROOT" ] || stop "No Quill extensions folder at: $ROOT"
DEST="$ROOT/mica"
if [ -e "$DEST" ] && ! grep -q '"id": "mica"' "$DEST/manifest.json" 2>/dev/null; then
  stop "$DEST exists and isn't this extension."
fi

ID="${MICA_SERVER:-$(mica_ids "$ROOT/types/mcp")}"
[ -n "$ID" ] || stop "Quill has no Mica server yet. Add it in Quill's settings, sign in, then run this again."
case "$ID" in *$'\n'*) stop "Quill has more than one Mica server. Pick one and run: MICA_SERVER=<id> scripts/install.sh
$ID" ;; esac
TYPES="$ROOT/types/mcp/$ID.d.ts"
[ -f "$TYPES" ] || stop "Quill has no types for a server called $ID."

# Keep a copy where scripts/validate.sh can check the code against it.
if [ -d quill-kit/types/mcp ]; then cp "$TYPES" quill-kit/types/mcp/; fi

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
cp -R extension "$TMP/mica"
cp -R standalone "$TMP/mica/standalone"
WHY=$(point_at "$TMP/mica" "$ID" "$TYPES") || stop "$WHY"

# The same two actions as single files, for as long as Quill won't enable the extension itself.
CUSTOM="$ROOT/customFunctions"
mkdir -p "$CUSTOM"
for f in "$TMP"/mica/standalone/*.ts; do
  to="$CUSTOM/$(basename "$f")"
  if [ -e "$to" ] && ! grep -q "Built from quill-mica" "$to"; then stop "$to exists and isn't ours."; fi
done
cp "$TMP"/mica/standalone/*.ts "$CUSTOM/"
rm -rf "$TMP/mica/standalone"

rm -rf "$DEST"
cp -R "$TMP/mica" "$DEST"
echo "Installed to $DEST"
echo "Installed two single-file functions to $CUSTOM"
echo "Using Mica server: $ID"
echo "In Quill, open Automations and click Reload."
