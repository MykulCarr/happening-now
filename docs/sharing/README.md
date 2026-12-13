# Sharing The Gnus

Printable and pasteable material for telling people about the site. Edit the
`.odt` files in LibreOffice (bracketed parts are yours to fill in); the `.pdf`
copies are ready to print. Every claim is checked against what the site really
does: if you change one, keep it true.

## With a logo: `logos/<idea>/`

One folder per logo idea (sunrise, on-air, cardinal, bluebird, vixen, wolf,
gnu; rebuilt 2026-12-10, when scoop and hummingbird retired; all are shown
on the admin page's Examples tile). Each has:

- **flyer**: the poster for a bulletin board, with the QR code and tear-off tabs.
- **qr-cards**: ten 3.5 x 2 in cards per page (business-card size; cut on the dashes, or print on card stock).
- **posting-request**: asks a bulletin-board approver (hospital or university) for permission to post the flyer.
- **letter**: to campus communications / signage about screens and newsletters.
- `logo-<idea>.png` / `.svg` and `qr-<idea>.png` (the QR code with the logo in the middle).

Every QR code was read back by a scanner from the printed PDF before it was kept.

## Without a logo

The main logo is the **gnu** (`logos/gnu/`; it was the bluebird until the rename on 2026-12-13). Every set was rebuilt that day for THE GNUS! and thegnus.net, with the credit line "brought to you by an implausibility of gnus" under the name on the flyer, the letterheads and the Product Hunt cover. The first,
no-logo flyer, cards and letters were retired on 2026-12-09 (they came from a
one-off script, so they could not be kept in step); they are in git history.
What is left here:

- **posts-and-listings**: ready-to-paste text for Reddit, Mastodon, AlternativeTo, Product Hunt and Indie Hackers (editable copy in `Templates/`).

## Product Hunt art: `product-hunt/`

`thumbnail-240.png` (the gnu, 240 x 240, the square Product Hunt asks
for) and five 1270 x 760 gallery images: a cover card, then real screenshots
of the live News, Weather, Markets and Today pages with only ZIP 60601
(downtown Chicago) set. Rebuild with `node tools/product-hunt.js` from this
folder's `tools/` (needs Chrome; analytics are blocked so it counts no
visits). Re-take them before launching, so the headlines are current.

## What the documents offer

- The flyer's tear-off tabs each carry a small plain QR code (no logo, so it
  still scans at 0.8 in), checked by a scanner when `kit.js` runs.
- Both letters offer a **custom news package** for a unit, department or
  area, which Mike sets up on their screen and keeps current. That is all
  that exists today; `docs/news-packages-plan.md` is how it would grow if
  asked for. Keep the letters to what is real.

## Rebuilding the logo sets

In `tools/`: `npm install`, then `node render-logos.js` (draws `art/` with
headless Chrome and test-scans each QR code), `node kit.js` (writes
`kit/<idea>/*.docx`), and `sh to-odt-pdf.sh kit/*/*.docx`. Copy the `.odt`
and `.pdf` files into `logos/<idea>/`. `art/` and `kit/` are scratch.

Then, from the repo root, `sh docs/sharing/tools/make-previews.sh` writes a
first-page picture (`<name>.jpg`) beside every PDF. The admin page's
Sharing kit tile (beta and live, behind the login) shows those pictures with
open and download buttons; each deploy copies this folder to `/admin/kit/`.
