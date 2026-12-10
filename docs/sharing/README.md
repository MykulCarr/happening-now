# Sharing Happening Now

Printable and pasteable material for telling people about the site. Edit the
`.odt` files in LibreOffice (bracketed parts are yours to fill in); the `.pdf`
copies are ready to print. Every claim is checked against what the site really
does: if you change one, keep it true.

## With a logo: `logos/<idea>/`

One folder per logo idea (sunrise, on-air, scoop, cardinal, bluebird,
hummingbird; all are shown on the admin page's Examples tile). Each has:

- **flyer**: the poster for a bulletin board, with the QR code and tear-off tabs.
- **qr-cards**: ten 3.5 x 2 in cards per page (business-card size; cut on the dashes, or print on card stock).
- **posting-request**: asks a bulletin-board approver (hospital or university) for permission to post the flyer.
- **letter**: to campus communications / signage about screens and newsletters.
- `logo-<idea>.png` / `.svg` and `qr-<idea>.png` (the QR code with the logo in the middle).

Every QR code was read back by a scanner from the printed PDF before it was kept.

## Without a logo (the first versions)

The main logo is the **Eastern bluebird** (`logos/bluebird/`).

The editable `.odt` copies are in `Templates/`; the `.pdf` copies sit here.


- **flyer**, **qr-cards**, **posting-request**, **letter**: as above, plain.
- **posts-and-listings**: ready-to-paste text for Reddit, Mastodon, AlternativeTo, Product Hunt and Indie Hackers.

## Rebuilding the logo sets

In `tools/`: `npm install`, then `node render-logos.js` (draws `art/` with
headless Chrome and test-scans each QR code), `node kit.js` (writes
`kit/<idea>/*.docx`), and `sh to-odt-pdf.sh kit/*/*.docx`. Copy the `.odt`
and `.pdf` files into `logos/<idea>/`. `art/` and `kit/` are scratch.

Then, from the repo root, `sh docs/sharing/tools/make-previews.sh` writes a
first-page picture (`<name>.jpg`) beside every PDF. The admin page's
Sharing kit tile (beta and live, behind the login) shows those pictures with
open and download buttons; each deploy copies this folder to `/admin/kit/`.
