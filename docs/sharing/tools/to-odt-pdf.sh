#!/bin/sh
# to-odt-pdf.sh kit/<logo>/*.docx : makes the .odt and .pdf beside each file with LibreOffice.
SO="/c/Program Files/LibreOffice/program/soffice.com"
for f in "$@"; do
  "$SO" --headless --norestore --convert-to odt --outdir "$(dirname "$f")" "$f" >/dev/null 2>&1
  "$SO" --headless --norestore --convert-to pdf --outdir "$(dirname "$f")" "${f%.docx}.odt" >/dev/null 2>&1
done
