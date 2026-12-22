#!/bin/bash
# Runs Quill's own validator on the manifest and every .ts file.
# Quill only finds an extension's types when it sits inside its extensions folder, so this checks a temporary
# copy laid out that way, with a stand-in for the Mica types that Quill generates once Mica is connected.
set -euo pipefail
cd "$(dirname "$0")/.."
KIT="${QUILL_KIT:-quill-kit}"
[ -f "$KIT/validate.js" ] || { echo "$KIT/ is missing: see README, 'Quill kit'."; exit 1; }
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
cp -R "$KIT/." "$tmp/"
[ -f "$tmp/types/mcp/mica.d.ts" ] || cp dev/types/mica.d.ts "$tmp/types/mcp/mica.d.ts"
rm -rf "$tmp/mica"; cp -R extension "$tmp/mica"
fail=0
check() {
  local out; out=$(node "$tmp/validate.js" "$1" --extensions-dir "$tmp" --json || true)
  if grep -q '"passed":true' <<<"$out"; then echo "ok    ${1#"$tmp/mica"}"; else echo "FAIL  ${1#"$tmp/mica"}"; echo "$out"; fail=1; fi
}
check "$tmp/mica"
while IFS= read -r f; do check "$f"; done < <(find "$tmp/mica" -name '*.ts' ! -name '*.d.ts' | sort)
exit $fail
