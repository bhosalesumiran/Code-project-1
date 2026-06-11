import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { CATEGORIES } from "./feeds.js";
import { fetchFeed } from "./lib/rss.js";

const PORT = process.env.PORT || 3000;
const CACHE_TTL_MS = 10 * 60 * 1000; // refresh feeds at most every 10 minutes
const PUBLIC_DIR = join(fileURLToPath(new URL(".", import.meta.url)), "public");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8"
};

// category id -> { fetchedAt, articles, errors, pending }
const cache = new Map();

function dedupe(articles) {
  const seen = new Set();
  return articles.filter((a) => {
    const key = a.link.replace(/[?#].*$/, "");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function loadCategory(category, force = false) {
  const cached = cache.get(category.id);
  if (cached?.pending) return cached.pending;
  if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached;
  }

  const pending = (async () => {
    const results = await Promise.allSettled(category.feeds.map((f) => fetchFeed(f)));
    const articles = dedupe(results.flatMap((r) => (r.status === "fulfilled" ? r.value : [])))
      .sort((a, b) => (b.publishedAt || "").localeCompare(a.publishedAt || ""))
      .slice(0, 120);
    const errors = results
      .map((r, i) => (r.status === "rejected" ? `${category.feeds[i].source}: ${r.reason.message}` : null))
      .filter(Boolean);

    // Keep the previous good articles if every feed failed this round.
    const entry =
      articles.length === 0 && cached?.articles?.length
        ? { ...cached, errors, fetchedAt: Date.now() }
        : { fetchedAt: Date.now(), articles, errors };
    cache.set(category.id, entry);
    return entry;
  })();

  cache.set(category.id, { ...(cached || { fetchedAt: 0, articles: [], errors: [] }), pending });
  try {
    return await pending;
  } finally {
    const entry = cache.get(category.id);
    if (entry) delete entry.pending;
  }
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(body);
}

async function serveStatic(res, urlPath) {
  const safePath = normalize(urlPath === "/" ? "/index.html" : urlPath).replace(/^(\.\.[/\\])+/, "");
  const filePath = join(PUBLIC_DIR, safePath);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403).end("Forbidden");
    return;
  }
  try {
    const data = await readFile(filePath);
    res.writeHead(200, { "Content-Type": MIME[extname(filePath)] || "application/octet-stream" });
    res.end(data);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain" }).end("Not found");
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  if (url.pathname === "/api/categories") {
    return sendJson(res, 200, CATEGORIES.map(({ id, label, icon, feeds }) => ({
      id, label, icon, sources: feeds.map((f) => f.source)
    })));
  }

  if (url.pathname === "/api/news") {
    const id = url.searchParams.get("category") || CATEGORIES[0].id;
    const category = CATEGORIES.find((c) => c.id === id);
    if (!category) return sendJson(res, 404, { error: `Unknown category: ${id}` });
    try {
      const force = url.searchParams.get("refresh") === "1";
      const { articles, errors, fetchedAt } = await loadCategory(category, force);
      return sendJson(res, 200, {
        category: category.id,
        fetchedAt: new Date(fetchedAt).toISOString(),
        count: articles.length,
        errors,
        articles
      });
    } catch (err) {
      return sendJson(res, 500, { error: err.message });
    }
  }

  return serveStatic(res, url.pathname);
});

server.listen(PORT, () => {
  console.log(`Pulse news app running at http://localhost:${PORT}`);
});
