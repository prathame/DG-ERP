#!/usr/bin/env bash
# Write runner env for Developer ID signing + notarization.
# Exits with instructions when the GitHub secrets are missing.
set -euo pipefail

out="${RUNNER_TEMP:-/tmp}/mac-notarize.env"
: >"$out"

missing=()
[ -n "${CSC_LINK:-}" ] || missing+=("CSC_LINK (base64 of the Developer ID Application .p12)")
[ -n "${CSC_KEY_PASSWORD:-}" ] || missing+=("CSC_KEY_PASSWORD")

has_api=0
if [ -n "${APPLE_API_KEY:-}" ] && [ -n "${APPLE_API_KEY_ID:-}" ] && [ -n "${APPLE_API_ISSUER:-}" ]; then
  has_api=1
fi
has_apple_id=0
if [ -n "${APPLE_ID:-}" ] && [ -n "${APPLE_APP_SPECIFIC_PASSWORD:-}" ] && [ -n "${APPLE_TEAM_ID:-}" ]; then
  has_apple_id=1
fi
if [ "$has_api" -eq 0 ] && [ "$has_apple_id" -eq 0 ]; then
  missing+=("APPLE_API_KEY + APPLE_API_KEY_ID + APPLE_API_ISSUER, or APPLE_ID + APPLE_APP_SPECIFIC_PASSWORD + APPLE_TEAM_ID")
fi

if [ "${#missing[@]}" -gt 0 ]; then
  echo "macOS 27 will not open a downloaded Dhandho.app until it is Developer ID signed and notarized."
  echo "Gatekeeper shows: \"Dhandho.app\" is damaged and can't be opened."
  echo "Add these GitHub Actions secrets, then re-run Desktop Build:"
  printf '  - %s\n' "${missing[@]}"
  exit 1
fi

if [ "$has_api" -eq 1 ]; then
  keyfile="${RUNNER_TEMP:-/tmp}/AuthKey.p8"
  if [ -f "$APPLE_API_KEY" ]; then
    keyfile="$APPLE_API_KEY"
  else
    printf '%s\n' "$APPLE_API_KEY" >"$keyfile"
    chmod 600 "$keyfile"
  fi
  printf 'APPLE_API_KEY=%q\n' "$keyfile" >>"$out"
  printf 'APPLE_API_KEY_ID=%q\n' "$APPLE_API_KEY_ID" >>"$out"
  printf 'APPLE_API_ISSUER=%q\n' "$APPLE_API_ISSUER" >>"$out"
fi

if [ "$has_apple_id" -eq 1 ]; then
  printf 'APPLE_ID=%q\n' "$APPLE_ID" >>"$out"
  printf 'APPLE_APP_SPECIFIC_PASSWORD=%q\n' "$APPLE_APP_SPECIFIC_PASSWORD" >>"$out"
  printf 'APPLE_TEAM_ID=%q\n' "$APPLE_TEAM_ID" >>"$out"
fi

echo "Wrote $out"
