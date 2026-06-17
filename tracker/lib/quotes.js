// Quote sourcing for the real-time tracker.
//
// Two keyless public providers are used so the app needs no API keys or
// dependencies:
//   - Coinbase spot price  (crypto)
//   - Stooq CSV quote       (stocks, indices, FX)
//
// Every network read is wrapped so a failure (offline, rate limit, restricted
// network policy) degrades gracefully to a simulated random walk seeded from
// the instrument's anchor price. That keeps the live stream moving in any
// environment while preferring real prices whenever they are reachable.

const COINBASE_SPOT = (base) =>
  `https://api.coinbase.com/v2/prices/${encodeURIComponent(base)}-USD/spot`;

const STOOQ_CSV = (symbol) =>
  `https://stooq.com/q/l/?s=${encodeURIComponent(symbol.toLowerCase())}&f=sd2t2ohlc&h&e=csv`;

// --- parsers (pure) -------------------------------------------------------

// Coinbase returns: { "data": { "base": "BTC", "currency": "USD", "amount": "65000.12" } }
export function parseCoinbaseSpot(json) {
  const amount = Number(json?.data?.amount);
  return Number.isFinite(amount) && amount > 0 ? amount : null;
}

// Stooq CSV header: Symbol,Date,Time,Open,High,Low,Close
// A symbol with no data comes back with "N/D" fields.
export function parseStooqCsv(csv) {
  const lines = csv.trim().split(/\r?\n/);
  if (lines.length < 2) return null;
  const cols = lines[1].split(",");
  if (cols.length < 7) return null;
  const open = Number(cols[3]);
  const close = Number(cols[6]);
  if (!Number.isFinite(close) || close <= 0) return null;
  return { price: close, open: Number.isFinite(open) && open > 0 ? open : null };
}

// One step of a bounded random walk. `volatility` is the max fractional move
// per tick (e.g. 0.002 == ±0.2%). `rand` is injectable for deterministic tests.
export function nextSimulatedPrice(price, volatility, rand = Math.random) {
  const drift = (rand() * 2 - 1) * volatility;
  const next = price * (1 + drift);
  return Math.max(0.01, Number(next.toFixed(price < 10 ? 5 : 2)));
}

// --- network reads --------------------------------------------------------

async function getJson(url, timeoutMs) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { "User-Agent": "LiveTicker/1.0", Accept: "application/json" }
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

async function getText(url, timeoutMs) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { "User-Agent": "LiveTicker/1.0", Accept: "text/csv,*/*" }
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
}

// Fetches a real quote for an instrument. Returns { price, open|null } or
// throws. Callers decide how to fall back.
export async function fetchQuote(instrument, timeoutMs = 8000) {
  if (instrument.type === "crypto") {
    const price = parseCoinbaseSpot(await getJson(COINBASE_SPOT(instrument.symbol), timeoutMs));
    if (price == null) throw new Error("no crypto price");
    return { price, open: null };
  }
  const quote = parseStooqCsv(await getText(STOOQ_CSV(instrument.symbol), timeoutMs));
  if (!quote) throw new Error("no quote data");
  return quote;
}
