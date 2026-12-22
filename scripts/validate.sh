#!/bin/bash
# Runs Quill's own validator on the manifest and every .ts file.
# Quill only finds an extension's types when it sits inside its extensions folder, so this checks a temporary
# copy laid out that way. It uses the Mica types Quill generated if scripts/install.sh has copied them into the kit,
# else a stand-in.
set -euo pipefail
cd "$(dirname "$0")/.."
. scripts/server.sh
KIT="${QUILL_KIT:-quill-kit}"
[ -f "$KIT/validate.js" ] || { echo "$KIT/ is missing: see README, 'Quill kit'."; exit 1; }
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
cp -R "$KIT/." "$tmp/"
rm -rf "$tmp/mica"; cp -R extension "$tmp/mica"; cp -R standalone "$tmp/mica/standalone"
id=$(mica_ids "$tmp/types/mcp" | tail -1)
if [ -n "$id" ]; then
  why=$(point_at "$tmp/mica" "$id" "$tmp/types/mcp/$id.d.ts") || { echo "$why"; exit 1; }
  echo "Checking against Quill's own types for $id"
else
  cp dev/types/mica.d.ts "$tmp/types/mcp/mica.d.ts"
  echo "Checking against stand-in types for Mica"
fi
fail=0
check() {
  local out; out=$(node "$tmp/validate.js" "$1" --extensions-dir "$tmp" --json || true)
  if grep -q '"passed":true' <<<"$out"; then echo "ok    ${1#"$tmp/mica"}"; else echo "FAIL  ${1#"$tmp/mica"}"; echo "$out"; fail=1; fi
}
check "$tmp/mica"
while IFS= read -r f; do check "$f"; done < <(find "$tmp/mica" -name '*.ts' ! -name '*.d.ts' | sort)
exit $fail
