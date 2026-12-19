#!/usr/bin/env bash
# Fail when a built Dhandho.app still carries Electron's broken linker signature.
set -euo pipefail

root="${1:-dist-electron/desktop}"
found=0

while IFS= read -r app; do
  found=1
  echo "Verifying $app"
  codesign --verify --deep --strict --verbose=2 "$app"
done < <(find "$root" -name 'Dhandho.app' -type d)

if [ "$found" -eq 0 ]; then
  echo "No Dhandho.app under $root"
  exit 1
fi
