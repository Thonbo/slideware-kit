#!/usr/bin/env bash
# Rebuild the phone's copy of the direct-link codec from the engine source, so deck
# and app always speak the same token format. Run after editing direct-link.ts.
set -euo pipefail
cd "$(dirname "$0")/.."
npx esbuild packages/slideware/src/engine/direct-link.ts --format=iife --global-name=DL \
  --outfile=speaker-app/app/src/main/assets/direct-link.js --log-level=warning \
  --banner:js="/* Generated from packages/slideware/src/engine/direct-link.ts by scripts/build-direct-asset.sh — do not edit. */"
