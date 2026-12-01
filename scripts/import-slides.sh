#!/usr/bin/env bash
# import-slides.sh <file.pdf|file.pptx|file.key> <deck> [prefix]
# Rasterises an existing deck into decks/<deck>/public/import/<prefix>-NN.jpg at
# 1920 px wide, and extracts the text per page to …/import/<prefix>-text/NN.txt,
# so slides can be rebuilt live (preferred) or dropped in as image slides.
# Needs: poppler (pdftoppm, pdftotext) and, for pptx/key, LibreOffice or Keynote.
set -euo pipefail
cd "$(dirname "$0")/.."
SRC="${1:?file}"; DECK="${2:?deck}"; PREFIX="${3:-$(basename "${SRC%.*}" | tr ' A-Z' '-a-z')}"
OUT="decks/$DECK/public/import"; mkdir -p "$OUT/$PREFIX-text"
TMP=$(mktemp -d)
case "${SRC##*.}" in
  pdf) PDF="$SRC" ;;
  pptx|ppt|odp)
    command -v soffice >/dev/null || { echo "install LibreOffice: brew install --cask libreoffice"; exit 1; }
    soffice --headless --convert-to pdf --outdir "$TMP" "$SRC" >/dev/null; PDF="$TMP/$(basename "${SRC%.*}").pdf" ;;
  key)
    osascript -e "tell application \"Keynote\" to export (open POSIX file \"$(cd "$(dirname "$SRC")"; pwd)/$(basename "$SRC")\") to POSIX file \"$TMP/k.pdf\" as PDF" >/dev/null; PDF="$TMP/k.pdf" ;;
  *) echo "unsupported: $SRC"; exit 1 ;;
esac
command -v pdftoppm >/dev/null || { echo "install poppler: brew install poppler"; exit 1; }
pdftoppm -jpeg -jpegopt quality=86 -scale-to-x 1920 -scale-to-y -1 "$PDF" "$TMP/p"
i=0; for f in $(ls "$TMP"/p-*.jpg | sort -V); do i=$((i+1)); NN=$(printf '%02d' $i); mv "$f" "$OUT/$PREFIX-$NN.jpg"
  pdftotext -f $i -l $i -layout "$PDF" "$OUT/$PREFIX-text/$NN.txt"; done
rm -rf "$TMP"
echo "✓ $i pages → $OUT/$PREFIX-NN.jpg (+ text). Next: the deck-content skill."
