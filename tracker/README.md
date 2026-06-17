# 📈 Live Ticker — Real-Time Financial Tracker

A self-hosted, zero-dependency real-time financial tracker. It streams live
prices for crypto, stocks, indices and FX to your browser over
Server-Sent Events, with flashing price updates, per-symbol sparklines, and a
session summary of advancers vs. decliners.

No API keys, no build step, no `node_modules` — just Node 18+.

## Run it

```bash
cd tracker
npm start
# open http://localhost:3100  (set PORT to change)
```

## How it works

- **`lib/quotes.js`** — keyless quote sourcing from two public providers plus a
  simulated fallback:
  - **Coinbase** spot prices for crypto (`BTC`, `ETH`, `SOL`, …).
  - **Stooq** CSV quotes for stocks (`aapl.us`), indices (`^spx`) and FX (`eurusd`).
  - When a provider is unreachable (offline, rate-limited, or a restricted
    network policy), the affected symbol continues on a bounded random walk
    seeded from its anchor price and is flagged **SIM** in the UI. Reachable
    symbols are flagged **LIVE**.
- **`server.js`** — an `http` server that keeps an in-memory price book:
  - A fast **tick** (every 1.5s) nudges each price and broadcasts a snapshot to
    all connected clients, so the dashboard always feels live.
  - A slower **real refresh** (every 15s) re-anchors each price to its real
    upstream value and adopts the provider's session open for the change figure.
  - Endpoints: `GET /api/quotes`, `GET /api/stream` (SSE),
    `POST /api/symbols` to track a new ticker, `DELETE /api/symbols/:symbol`.
- **`public/`** — a vanilla-JS dashboard. It subscribes to the SSE stream,
  flashes prices green/red on each tick, draws sparklines, and remembers any
  symbols you add (in `localStorage`) so they reappear on reload.

## Add your own symbols

Type a ticker into the box in the header:

| Asset  | Example      | Provider |
| ------ | ------------ | -------- |
| Crypto | `BTC`, `DOGE`| Coinbase |
| Stock  | `aapl.us`    | Stooq    |
| Index  | `^spx`       | Stooq    |
| FX     | `eurusd`     | Stooq    |

The server validates a new symbol with one real upstream read before it starts
streaming, so unresolvable tickers are rejected with a clear message.

## Test

```bash
cd tracker
npm test
```

Covers the quote parsers, the deterministic simulated walk, and symbol
classification.

> Prices are sourced from public endpoints and may be delayed. This project is
> for tracking and education only — **not investment advice**.
