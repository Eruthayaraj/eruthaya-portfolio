# Eruthaya Raj: portfolio site

Static site (Vite + TypeScript, three.js) with a small private settings page, deployed on Cloudflare Workers.

## Run and test

```bash
npm install
npm run typecheck
npm test
npm run build
```

`npm run dev` serves the pages only. For the API and the admin page, use the Pages emulator:

```bash
cp .dev.vars.example .dev.vars   # then fill in local-only values
npm run build
npm run preview:pages            # http://localhost:8788
```

`.dev.vars` is ignored by git. **Never commit it**, and never put production secrets in it or
anywhere else in the project. If you upload files through the GitHub website, `.gitignore` does not
protect you, so do not select it there.

## Editing the live site

Open `/admin/` to change the photo, ARN, email, phone, page text, strengths, and to add Text,
Certificates or Questions and answers sections. The admin API returns 404 unless `ADMIN_PASSWORD`,
`SESSION_SECRET` and the `PORTFOLIO_KV` binding are all present.

Certificate images are uploaded under "Certificate images" on `/admin` (at most 6; JPEG, PNG or WebP; 2 MB after the browser
resizes them) and appear in the "Certified by examination" section; remove sensitive details (PAN, date of birth, address,
registration or enrolment number, QR code) before uploading.

The WhatsApp number is under Contact and ARN; change it there, or leave it empty to remove the button.
The link preview image is `public/og-image.png`, drawn from `scripts/og-image.html`.

Edits are rendered on the server (`functions/index.ts`) into the static page. If storage is missing,
unreadable or invalid, the page is served as built. `index.html` holds the original wording and
`shared/content.ts` repeats it for the admin page; a test keeps them equal.

## Deployment (GitHub to Cloudflare Workers)

The live site is a Cloudflare Worker (`eruthaya-portfolio`) connected to the GitHub repository,
configured by `wrangler.jsonc`.

| Setting | Value |
| --- | --- |
| Build command | `npm run build` |
| Deploy command | `npx wrangler deploy` |
| Node version | from `.node-version` |

- The `PORTFOLIO_KV` binding comes from `wrangler.jsonc` (Wrangler creates the namespace). The
  secrets `ADMIN_PASSWORD` and `SESSION_SECRET` are set in the dashboard.
- `npm run build` compiles `functions/` into `dist/_worker.js`, the Worker's entry point.
- Cloudflare Pages remains possible (build output `dist`, binding and secrets set in the dashboard).
  Pages ignores a Wrangler file without `pages_build_output_dir`; do not add that key.

## Hand-over package

```bash
npm run package
```

This writes `release/eruthayaraj-portfolio.zip`: `START-HERE.html` (from
`handover/start-here.html`, the step-by-step setup guide) and `website-code/`, the files to put in
the GitHub repository. Only allow-listed files are included, under 100 so they can be uploaded in a
browser.

## Notes

- KV is eventually consistent: edits can take up to about 60 seconds to appear everywhere, and login
  throttling is best effort.
