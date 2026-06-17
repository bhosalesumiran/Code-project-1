import http from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { DEFAULT_SYMBOLS, classifySymbol } from "./symbols.js";
import { fetchQuote, nextSimulatedPrice } from "./lib/quotes.js";

const PORT = process.env.PORT || 3100;
const TICK_MS = 1500; // push a (possibly simulated) update this often
const REAL_REFRESH_MS = 15000; // re-anchor to a real upstream price this often
const HISTORY = 60; // sparkline points kept per instrument
const PUBLIC_DIR = join(fileURLToPath(new URL(".", import.meta.url)), "public");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8"
};

// Per-instrument volatility used only for the simulated fallback walk.
const VOLATILITY = { crypto: 0.0035, stock: 0.0015, index: 0.0008, fx: 0.0004 };

// symbol -> live state record
const book = new Map();
// connected Server-Sent Events response streams
const clients = new Set();

function seed(instrument) {
  const price = instrument.base;
  return {
    symbol: instrument.symbol,
    name: instrument.name,
    type: instrument.type,
    price,
    reference: price, // session open; change is measured against this
    open: null,
    source: "sim", // becomes "live" once a real fetch lands
    history: [price],
    updatedAt: Date.now()
  };
}

function publicRecord(s) {
  const change = s.price - s.reference;
  return {
    symbol: s.symbol,
    name: s.name,
    type: s.type,
    price: s.price,
    change: Number(change.toFixed(s.price < 10 ? 5 : 2)),
    changePct: s.reference ? Number(((change / s.reference) * 100).toFixed(2)) : 0,
    source: s.source,
    history: s.history,
    updatedAt: s.updatedAt
  };
}

function snapshot() {
  return [...book.values()].map(publicRecord);
}

function record(s) {
  s.history.push(s.price);
  if (s.history.length > HISTORY) s.history.shift();
  s.updatedAt = Date.now();
}

// One simulated nudge per instrument, broadcast to all stream clients. Keeps
// the dashboard alive between (and during) real upstream refreshes.
function tick() {
  for (const s of book.values()) {
    s.price = nextSimulatedPrice(s.price, VOLATILITY[s.type] ?? 0.001);
    record(s);
  }
  broadcast("tick", snapshot());
}

// Re-anchor every instrument to a real upstream price when reachable. On the
// first successful read we also adopt the provider's open (if any) as the
// session reference so the change figure matches the trading day.
async function refreshReal() {
  await Promise.allSettled(
    [...book.values()].map(async (s) => {
      try {
        const { price, open } = await fetchQuote(s);
        if (s.source === "sim") {
          s.reference = open ?? price;
          s.history = [price];
        } else if (open != null) {
          s.reference = open;
        }
        s.price = price;
        s.open = open;
        s.source = "live";
        record(s);
      } catch {
        // leave the simulated value in place
      }
    })
  );
  broadcast("tick", snapshot());
}

function broadcast(event, data) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of clients) res.write(payload);
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(body);
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf-8"));
  } catch {
    return {};
  }
}

// Anchor price for a freshly added symbol when no live quote is available yet.
const DEFAULT_BASE = { crypto: 100, stock: 100, index: 1000, fx: 1 };

// Adds a user-supplied symbol. A live upstream read is attempted first; if it
// fails (offline / rate limited / restricted network) the symbol is still
// tracked on the simulated walk and the periodic refresh upgrades it to live
// once a real price becomes reachable.
async function addSymbol({ symbol, name, type }) {
  const clean = String(symbol || "").trim();
  if (!clean) throw new Error("symbol is required");
  if (book.has(clean)) return publicRecord(book.get(clean));
  const resolvedType = type || classifySymbol(clean);
  const instrument = { symbol: clean, name: name?.trim() || clean.toUpperCase(), type: resolvedType };

  let s;
  try {
    const { price, open } = await fetchQuote(instrument);
    s = seed({ ...instrument, base: price });
    s.reference = open ?? price;
    s.open = open;
    s.source = "live";
  } catch {
    s = seed({ ...instrument, base: DEFAULT_BASE[resolvedType] ?? 100 });
  }
  book.set(clean, s);
  return publicRecord(s);
}

async function serveStatic(res, urlPath) {
  const safePath = normalize(urlPath === "/" ? "/index.html" : urlPath).replace(/^(\.\.[/\\])+/, "");
  const filePath = join(PUBLIC_DIR, safePath);
  if (!filePath.startsWith(PUBLIC_DIR)) return void res.writeHead(403).end("Forbidden");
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

  if (url.pathname === "/api/quotes") {
    return sendJson(res, 200, { tickMs: TICK_MS, quotes: snapshot() });
  }

  if (url.pathname === "/api/stream") {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no"
    });
    res.write(`event: snapshot\ndata: ${JSON.stringify(snapshot())}\n\n`);
    clients.add(res);
    req.on("close", () => clients.delete(res));
    return;
  }

  if (url.pathname === "/api/symbols" && req.method === "POST") {
    try {
      const created = await addSymbol(await readBody(req));
      broadcast("snapshot", snapshot());
      return sendJson(res, 201, created);
    } catch (err) {
      return sendJson(res, 400, { error: `Could not add symbol: ${err.message}` });
    }
  }

  if (url.pathname.startsWith("/api/symbols/") && req.method === "DELETE") {
    const sym = decodeURIComponent(url.pathname.slice("/api/symbols/".length));
    const existed = book.delete(sym);
    if (existed) broadcast("snapshot", snapshot());
    return sendJson(res, existed ? 200 : 404, { removed: existed, symbol: sym });
  }

  return serveStatic(res, url.pathname);
});

if (process.env.NODE_ENV !== "test") {
  for (const instrument of DEFAULT_SYMBOLS) book.set(instrument.symbol, seed(instrument));
  server.listen(PORT, () => console.log(`Live Ticker running at http://localhost:${PORT}`));
  refreshReal();
  setInterval(tick, TICK_MS);
  setInterval(refreshReal, REAL_REFRESH_MS);
}

export { server, addSymbol, snapshot, book, seed };
