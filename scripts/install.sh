#!/bin/bash
# Copies the extension into Quill. Run again after a change, then restart Quill.
# Pass a different extensions folder as the first argument if yours isn't in the usual place.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="${1:-$HOME/Library/Application Support/Quill/extensions}"
[ -d "$ROOT" ] || { echo "No Quill extensions folder at: $ROOT"; exit 1; }
DEST="$ROOT/mica"
if [ -e "$DEST" ] && ! grep -q '"id": "mica"' "$DEST/manifest.json" 2>/dev/null; then
  echo "$DEST exists and isn't this extension. Nothing was changed."; exit 1
fi
rm -rf "$DEST"
cp -R extension "$DEST"
echo "Installed to $DEST. Restart Quill to load it."
