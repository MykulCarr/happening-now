#!/bin/sh
# A first-page picture (<name>.jpg) beside every PDF in docs/sharing, for the
# admin page's Sharing kit. Run from the repo root after rebuilding the kit:
#   sh docs/sharing/tools/make-previews.sh
# LibreOffice opens a PDF in Draw and exports its first page.
SO="/c/Program Files/LibreOffice/program/soffice.com"
find docs/sharing -name '*.pdf' -not -path '*/tools/*' | while read -r pdf; do
  "$SO" --headless --convert-to jpg --outdir "$(dirname "$pdf")" "$pdf" >/dev/null 2>&1 && echo "${pdf%.pdf}.jpg"
done
