# Eruthaya Raj: portfolio site

Static site (Vite + TypeScript, three.js) with a small private settings page, built for Cloudflare Pages.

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

The WhatsApp number is under Contact and ARN; change it there, or leave it empty to remove the button.
The link preview image is `public/og-image.png`, drawn from `scripts/og-image.html`.

Edits are rendered on the server (`functions/index.ts`) into the static page. If storage is missing,
unreadable or invalid, the page is served as built. `index.html` holds the original wording and
`shared/content.ts` repeats it for the admin page; a test keeps them equal.

## Deployment (GitHub to Cloudflare Pages)

The repository is connected to a Cloudflare Pages project through Git integration. A push to `main`
builds and deploys production; other branches get preview addresses, which are public to anyone who
has the link. A failed build leaves the previous deployment running.

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Node version | from `.node-version` |

- Set in the dashboard, not in the repository: the KV binding `PORTFOLIO_KV` and the Production
  secrets `ADMIN_PASSWORD` and `SESSION_SECRET`. Changes apply from the next deployment.
- Do not add a Wrangler config file with `pages_build_output_dir`: it would replace the dashboard
  settings.
- The project must be created by importing the Git repository. A Direct Upload (drag and drop)
  project can never be switched to Git integration.
- `npm run build` compiles `functions/` into `dist/_worker.js`, so the local preview serves the same
  code that is deployed.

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
- Cloudflare now points new projects at Workers static assets. Pages remains supported, and moving
  to Workers later means serving `dist` as static assets and routing `/api/*` through a Worker that
  reuses the modules in `server/`.
