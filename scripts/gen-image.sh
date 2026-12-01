#!/usr/bin/env bash
#
# Render an image through the local Codex CLI's built-in GPT Image generation.
#
#   gen-image.sh <output-path> <prompt> [reference-image ...]
#
# Output path is relative to the current working directory, so run it from the
# project root you are working in.
#
# Billing: this goes through `codex exec`, which uses the ChatGPT account that
# `codex login` authenticated. It must never be swapped for the OpenAI Images
# API — that bills separately. If Codex refuses the render because of usage
# limits, this script fails loudly rather than falling back.

set -euo pipefail

if [ "$#" -lt 2 ]; then
  echo "usage: gen-image.sh <output-path> <prompt> [reference-image ...]" >&2
  exit 2
fi

OUT="$1"; shift
PROMPT="$1"; shift

CODEX="$(command -v codex || true)"
if [ -z "$CODEX" ] || [ ! -x "$CODEX" ]; then
  echo "codex CLI not found on PATH. Install it with: npm install -g @openai/codex" >&2
  exit 1
fi

if ! "$CODEX" login status 2>&1 | grep -qi 'chatgpt'; then
  echo "codex is not logged in with a ChatGPT account. Run: codex login" >&2
  echo "Do not set OPENAI_API_KEY for this workflow — it bills separately." >&2
  exit 1
fi

mkdir -p "$(dirname "$OUT")"

# Assembled with printf so no shell expansion touches the literal $imagegen.
REFS=""
if [ "$#" -gt 0 ]; then
  REFS=$'\n\nUse these existing files as reference images:'
  for r in "$@"; do
    [ -f "$r" ] || { echo "reference image not found: $r" >&2; exit 1; }
    REFS="$REFS"$'\n- '"$r"
  done
fi

FULL=$(printf '%s %s%s\n\nSave the final image to %s (create the directory if needed). Do not modify any other file in this repository. Do not commit anything.' \
  '$imagegen' "$PROMPT" "$REFS" "$OUT")

# --skip-git-repo-check: Codex otherwise refuses to run outside a git repo, which
# would block rendering into scratch dirs. Writes stay scoped by the sandbox and
# by the single output path named in the prompt.
# </dev/null: stop codex exec waiting on stdin for extra prompt text.
"$CODEX" exec --sandbox workspace-write --skip-git-repo-check "$FULL" </dev/null

if [ ! -f "$OUT" ]; then
  echo "codex finished but $OUT was not written." >&2
  exit 1
fi

echo "wrote $OUT"
