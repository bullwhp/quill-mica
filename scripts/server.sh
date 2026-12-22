# Shared by install.sh and validate.sh: points a copy of the extension at the id Quill gave a Mica server.

# mica_ids <types/mcp folder>: the ids of the Mica servers Quill has written types for, one per line.
mica_ids() { ls "$1" 2>/dev/null | grep -i 'mica.*\.d\.ts$' | sed 's/\.d\.ts$//' || true; }

# point_at <extension copy> <id> <types file>: prints a reason and returns 1 if it can't.
point_at() {
  local dir="$1" missing="" m
  export ID="$2" VAR
  VAR=$( { grep -oE 'export (declare )?(const|namespace) [A-Za-z_$][A-Za-z0-9_$]*' "$3" || true; } | head -1 | awk '{print $NF}')
  [ -n "$VAR" ] || { echo "Couldn't read Quill's types for $ID ($3)."; return 1; }
  for m in searchDocs listFolders listDocs getOutline readDoc createDoc editDoc; do
    grep -qE "(^|[^A-Za-z0-9_])$m([^A-Za-z0-9_]|\$)" "$3" || missing="$missing $m"
  done
  [ -z "$missing" ] || { echo "Quill's types for $ID have no:$missing."; return 1; }
  perl -pi -e 's/"mcp": \["mica"\]/"mcp": ["$ENV{ID}"]/' "$dir/manifest.json"
  perl -pi -e 's/^import \{ mica \} from .\@quill\/mcp\/mica.$/import { $ENV{VAR} } from \x27\@quill\/mcp\/$ENV{ID}\x27/; s/=> mica as unknown/=> $ENV{VAR} as unknown/' "$dir/lib/mica.ts"
  local f
  for f in "$dir"/standalone/*.ts; do
    [ -e "$f" ] || continue
    perl -pi -e 's/^( \* \@requires) mica$/$1 $ENV{ID}/; s/^import \{ mica \} from .\@quill\/mcp\/mica.$/import { $ENV{VAR} } from \x27\@quill\/mcp\/$ENV{ID}\x27/; s/=> mica as unknown/=> $ENV{VAR} as unknown/' "$f"
    if ! grep -q "@requires $ID\$" "$f" || ! grep -q "=> $VAR as unknown" "$f"; then echo "Couldn't point $(basename "$f") at $ID."; return 1; fi
  done
  if ! grep -q "\"mcp\": \[\"$ID\"\]" "$dir/manifest.json" || ! grep -q "import { $VAR } from '@quill/mcp/$ID'" "$dir/lib/mica.ts" ||
    ! grep -q "=> $VAR as unknown" "$dir/lib/mica.ts"; then
    echo "Couldn't point the extension at $ID."; return 1
  fi
}
