#!/usr/bin/env bash
# Fail unless each built Dhandho.app is Developer ID signed and notarized.
# An ad-hoc signature verifies locally and still shows as damaged after a browser download.
set -euo pipefail

root="${1:-dist-electron/desktop}"
found=0

while IFS= read -r app; do
  found=1
  echo "Verifying $app"
  codesign --verify --deep --strict --verbose=2 "$app"
  info="$(codesign -dv --verbose=4 "$app" 2>&1 || true)"
  echo "$info"
  if echo "$info" | grep -q "Signature=adhoc"; then
    echo "Ad-hoc signature is not enough. macOS rejects the downloaded app as damaged."
    exit 1
  fi
  if ! echo "$info" | grep -q "Notarization Ticket=stapled"; then
    echo "Notarization ticket is not stapled."
    exit 1
  fi
done < <(find "$root" -name 'Dhandho.app' -type d)

if [ "$found" -eq 0 ]; then
  echo "No Dhandho.app under $root"
  exit 1
fi
