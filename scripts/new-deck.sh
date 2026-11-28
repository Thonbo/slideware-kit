#!/usr/bin/env bash
# new-deck.sh <name> ["Deck title"] [theme]
# Creates decks/<name> from decks/_template, fills brand.ts, links the workspace.
set -euo pipefail
cd "$(dirname "$0")/.."
NAME="${1:?usage: new-deck.sh <name> [\"Title\"] [theme: default|dark-orange|modernist]}"
TITLE="${2:-$NAME}"
THEME="${3:-default}"
[[ "$NAME" =~ ^[a-z0-9][a-z0-9-]*$ ]] || { echo "name must be kebab-case (it becomes the URL path /$NAME/)"; exit 1; }
DEST="decks/$NAME"
[ -e "$DEST" ] && { echo "$DEST already exists"; exit 1; }

rsync -a --exclude node_modules --exclude dist --exclude '*.tsbuildinfo' decks/_template/ "$DEST/"
perl -pi -e "s/\"name\": \"deck-template\"/\"name\": \"deck-$NAME\"/" "$DEST/package.json"
TITLE="$TITLE" perl -pi -e 'BEGIN { ($t = $ENV{TITLE}) =~ s/\x27/\\\x27/g } s/title: \x27Untitled deck\x27/title: \x27$t\x27/' "$DEST/src/brand.ts"
perl -pi -e "s/DEFAULT_THEME_ID = 'default'/DEFAULT_THEME_ID = '$THEME'/" "$DEST/src/presentation/theme-registry.ts"

cat > "$DEST/CLAUDE.md" <<MD
# $TITLE

A Slideware deck. Read \`../../CLAUDE.md\` and \`../../rules/README.md\` first —
the rules there apply here.

## Source of truth
- Content source: _(Figma file key + page + ordering frame / manuscript / PDF / pptx — fill in)_
- Design system: \`$THEME\` (see \`../../design-systems/\`)
- Image style: _(skill name, or "none")_
- Notes language: _(the language you will speak)_

## Deck-specific rules
- _(add as they come up)_

## Run
\`npm run dev\` → http://localhost:5199 · \`npm run relay\` for the phone
Publish: \`npm run build:site\` → \`site/public/$NAME/\`
MD

npm install --silent >/dev/null 2>&1 || npm install
echo "Created $DEST  →  cd $DEST && npm run dev"
