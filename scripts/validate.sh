#!/bin/bash
# Runs Quill's own validator. Needs a copy of Quill's extensions folder in quill-kit/ (gitignored).
set -euo pipefail
cd "$(dirname "$0")/.."
[ -f quill-kit/validate.js ] || { echo "quill-kit/ is missing: see README, 'Quill kit'."; exit 1; }
node quill-kit/validate.js extension --extensions-dir quill-kit --json
