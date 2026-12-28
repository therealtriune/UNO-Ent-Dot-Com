# Cloudflare Pages 20,000-File Limit & Scaling Guide

## Why Cloudflare Pages is emailing build failures right now
The live site (`https://unoent.com/`) is currently served by **GitHub Pages** behind Cloudflare proxy and the `uno-ent-ad-targeting` Worker (`Workers Builds` succeeds on every commit).

However, the `uno-ent-dot-com` **Cloudflare Pages** project is connected to the same GitHub repository and fails immediately (`0s`) on every commit because the repository tracks **23,230+ files**, exceeding **Cloudflare Pages' 20,000-file deployment limit** (Free plan) — and growing by ~4,000 articles/month.

---

## Option A — Stop the failure emails immediately (stay on GitHub Pages)
1. Open Cloudflare Dashboard → **Workers & Pages** → **uno-ent-dot-com**.
2. Go to **Settings → Builds & deployments** and either:
   - Disconnect the Git integration (if this Pages project is unused), **or**
   - Disable automatic production/preview builds until you migrate off static committed HTML.
3. GitHub Pages continues serving `https://unoent.com/`, and `Workers Builds: uno-ent-ad-targeting` continues deploying Worker updates automatically when PRs merge to `main`.

---

## Option B — Migrate to Cloudflare Pages + Dynamic SSR (removes the file limit forever)
To host `unoent.com` natively on Cloudflare without hitting either Cloudflare Pages' **20,000-file limit** or GitHub Pages' **1 GB published-site limit**:

1. **Store articles in Cloudflare D1** (SQLite at the edge) instead of committing 19,600+ HTML files:
   - One table `articles(slug PRIMARY KEY, source, title, excerpt, summary, category, link, thumbnail, date, body_html, layout, kicker, byline)`.
   - Enable **FTS5** virtual table `articles_fts` to replace the **9.82 MB** `search-index.json` with instant server-side search (<5 KB JSON per query).
2. **Serve static shell assets only** (`index.html`, `style.css`, `app.js`, `images/`, favicons, `robots.txt`, `ads.txt`, `404.html` — **< 50 files total**).
3. **Render `/articles/:slug/`, `/category/:cat/`, `/topic/:slug/`, `/page/:n/`, `rss.xml`, and `sitemap.xml` dynamically** in a Cloudflare Worker / Pages Function with edge caching (`Cache-Control: public, s-maxage=300, stale-while-revalidate=3600`).
4. **Update `fetch_feeds.py` & `check_links.py`** to upsert/delete rows in D1 (via Cloudflare's D1 REST API) instead of committing generated HTML back to `main`.
5. **Drop generated directories (`articles/`, `category/`, `page/`, `topic/`, `search-index.json`) from `main`** once DNS cutover is verified, shrinking `.git` dramatically and making every push instantaneous.
