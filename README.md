# 📰 Pulse — Your News Briefing

A self-hosted news reader that aggregates the latest headlines across the topics
you care about:

- **📈 Finance & Markets** — CNBC, MarketWatch, Economic Times, Yahoo Finance, Livemint
- **🌍 Global News** — BBC World, Al Jazeera, The Guardian, NYT World
- **🛰️ Geopolitics** — Foreign Policy, The Diplomat, War on the Rocks, Foreign Affairs
- **🏛️ Domestic Politics** — The Hindu, Indian Express, NDTV, Hindustan Times
- **🚀 Startups & VC** — TechCrunch, Inc42, YourStory, VentureBeat
- **💻 Technology** — The Verge, Ars Technica, Wired

Everything is pulled from the publishers' public RSS feeds — **no API keys, no
accounts, no npm dependencies**. All you need is Node.js 18+.

## Running it

```bash
node server.js
```

Then open <http://localhost:3000>. To use a different port:

```bash
PORT=8080 node server.js
```

## Features

- Category tabs with your last-viewed category remembered
- Instant search/filter across headlines, summaries, and sources
- Relative timestamps ("2h ago") and source badges on every story
- Article thumbnails where feeds provide them
- Dark and light themes (toggle with ◐, preference saved)
- Manual refresh (⟳) that bypasses the cache
- Server-side caching (10 minutes per category) so you don't hammer publishers
- Graceful degradation: if a source is down, the rest still load and you're told
  which ones failed

## Customising your sources

All feeds live in [`feeds.js`](feeds.js). Each category is a list of
`{ source, url }` entries — add, remove, or replace feeds and restart the
server. Any standard RSS 2.0 or Atom feed works. For example, to track US
politics instead of (or alongside) Indian politics:

```js
{ source: "Politico", url: "https://rss.politico.com/politics-news.xml" },
{ source: "The Hill", url: "https://thehill.com/news/feed/" }
```

## How it works

- `server.js` — zero-dependency HTTP server. Serves the static UI and exposes
  `GET /api/categories` and `GET /api/news?category=<id>[&refresh=1]`.
  Feeds within a category are fetched in parallel with a 12s timeout each,
  deduplicated, sorted newest-first, and cached for 10 minutes.
- `lib/rss.js` — small RSS 2.0 / Atom parser (CDATA, HTML entities, media
  thumbnails, Atom link relations).
- `public/` — vanilla HTML/CSS/JS frontend, no build step.

## Tests

```bash
node --test
```

---

## Also in this repo: 📈 Live Ticker

A companion **real-time financial tracker** lives in [`tracker/`](tracker/). It
streams crypto, stock, index, and FX prices to your browser over Server-Sent
Events with flashing price updates and live sparklines — also zero-dependency,
also Node 18+.

```bash
cd tracker && npm start   # http://localhost:3100
```

See [`tracker/README.md`](tracker/README.md) for details.
