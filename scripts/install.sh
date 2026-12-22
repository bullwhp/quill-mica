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
cd "$(dirname "$0")/.."
ROOT="${1:-$HOME/Library/Application Support/Quill/extensions}"
[ -d "$ROOT" ] || { echo "No Quill extensions folder at: $ROOT"; exit 1; }
DEST="$ROOT/mica"
if [ -e "$DEST" ] && ! grep -q '"id": "mica"' "$DEST/manifest.json" 2>/dev/null; then
  echo "$DEST exists and isn't this extension. Nothing was changed."; exit 1
fi

ID="${MICA_SERVER:-}"
if [ -z "$ID" ]; then
  FOUND=$(cd "$ROOT/types/mcp" 2>/dev/null && ls | grep -i 'mica.*\.d\.ts$' | sed 's/\.d\.ts$//' || true)
  case $(printf '%s' "$FOUND" | grep -c . || true) in
    0) echo "Quill has no Mica server yet. Add it in Quill's settings, sign in, then run this again."; exit 1 ;;
    1) ID="$FOUND" ;;
    *) echo "Quill has more than one Mica server. Pick one and run: MICA_SERVER=<id> scripts/install.sh"; echo "$FOUND"; exit 1 ;;
  esac
fi
TYPES="$ROOT/types/mcp/$ID.d.ts"
[ -f "$TYPES" ] || { echo "Quill has no types for a server called $ID."; exit 1; }

# Keep a copy where scripts/validate.sh can check the code against it.
if [ -d quill-kit/types/mcp ]; then cp "$TYPES" quill-kit/types/mcp/; fi

VAR=$(grep -oE 'export (declare )?const [A-Za-z_$][A-Za-z0-9_$]*' "$TYPES" | head -1 | awk '{print $NF}')
[ -n "$VAR" ] || { echo "Couldn't read Quill's types for $ID. Nothing was installed."; exit 1; }
MISSING=""
for m in searchDocs listFolders listDocs getOutline readDoc createDoc editDoc; do
  grep -qE "(^|[^A-Za-z0-9_])$m([^A-Za-z0-9_]|\$)" "$TYPES" || MISSING="$MISSING $m"
done
[ -z "$MISSING" ] || { echo "Quill's types for $ID have no:$MISSING. Nothing was installed."; exit 1; }

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
cp -R extension "$TMP/mica"
export ID VAR
perl -pi -e 's/"mcp": \["mica"\]/"mcp": ["$ENV{ID}"]/' "$TMP/mica/manifest.json"
perl -pi -e 's/^( \* \@requires) mica$/$1 $ENV{ID}/' "$TMP"/mica/functions/*.ts
perl -pi -e "s/^import \\{ mica \\} from '\\@quill\\/mcp\\/mica'/import { \$ENV{VAR} } from '\\@quill\\/mcp\\/\$ENV{ID}'/; s/\\bmica\\.(?=[a-z]+[A-Z]\\w*\\()/\$ENV{VAR}./g" "$TMP/mica/lib/mica.ts"
if [ "$ID" != mica ] && ! { grep -q "\"mcp\": \[\"$ID\"\]" "$TMP/mica/manifest.json" && grep -q "@quill/mcp/$ID'" "$TMP/mica/lib/mica.ts"; }; then
  echo "Couldn't point the extension at $ID. Nothing was installed."; exit 1
fi

rm -rf "$DEST"
cp -R "$TMP/mica" "$DEST"
echo "Installed to $DEST"
echo "Using Mica server: $ID"
echo "In Quill, open Automations and click Reload."
