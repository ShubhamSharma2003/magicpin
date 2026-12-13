# godrejbuilder.co.in clone

A mirror of https://www.godrejbuilder.co.in, captured on 2026-12-13.

## Run

```bash
npm start            # or: node server.js
# open http://localhost:3000   (PORT=8080 npm start to change the port)
```

No dependencies. Node 18 or newer.

## Layout

| Path | What it holds |
|------|---------------|
| `public/` | The site's built React app (`index.html`, `assets/`), every uploaded image (`uploads/`), favicons, logos, PDFs, `robots.txt`, `sitemap.xml` |
| `data/` | A snapshot of the site's backend API: 35 projects, 8 blogs, cities, locations, developers, property types, statuses, site/homepage settings, home sections |
| `server.js` | Serves `public/` with SPA fallback and answers `/api/*` from `data/` |

## How it differs from the live site

- The bundle's API base URL `https://backend.godrejbuilder.co.in/api` was changed to `/api`, so all data is served locally.
- `/api/projects` reproduces the live filters (city, location, developer, status, propertyType, configuration, min/max price, isFeatured, page, limit). Free-text `search` is a plain substring match, so its results can differ slightly from the live server's.
- Lead and enquiry forms POST to `/api/leads`; submissions are appended to `leads.jsonl` (git-ignored) instead of going to the original backend.
- The original Google Ads tag (`AW-18461404690`) was removed from `index.html`.
- The `/admin` panel loads but cannot log in: there is no backend.
- A few images (homepage hero banners, some mobile banners) and the hero video are hot-linked from `gplwebsitecdnblob.blob.core.windows.net` and `assets.mixkit.co`, exactly as on the live site.
