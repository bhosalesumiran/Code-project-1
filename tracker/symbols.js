// Default instruments the tracker streams out of the box. Each entry is just a
// ticker, a display name, an asset type, and a recent anchor price used to seed
// the simulated fallback when the upstream provider is unreachable.
//
// type drives which upstream provider is queried:
//   "crypto" -> Coinbase spot API   (symbol is a USD pair base, e.g. "BTC")
//   "stock"  -> Stooq CSV quote      (symbol is a Stooq ticker, e.g. "aapl.us")
//   "index"  -> Stooq CSV quote      (symbol is a Stooq index code, e.g. "^spx")
//   "fx"     -> Stooq CSV quote      (symbol is an FX pair, e.g. "eurusd")

export const DEFAULT_SYMBOLS = [
  { symbol: "BTC", name: "Bitcoin", type: "crypto", base: 65000 },
  { symbol: "ETH", name: "Ethereum", type: "crypto", base: 3400 },
  { symbol: "SOL", name: "Solana", type: "crypto", base: 150 },
  { symbol: "aapl.us", name: "Apple", type: "stock", base: 210 },
  { symbol: "msft.us", name: "Microsoft", type: "stock", base: 440 },
  { symbol: "nvda.us", name: "NVIDIA", type: "stock", base: 125 },
  { symbol: "tsla.us", name: "Tesla", type: "stock", base: 180 },
  { symbol: "^spx", name: "S&P 500", type: "index", base: 5400 },
  { symbol: "eurusd", name: "EUR / USD", type: "fx", base: 1.08 }
];

// How a freshly added/looked-up symbol is classified when the client does not
// say. Crypto bases are short, all-caps, no dot; everything else is a stock.
export function classifySymbol(symbol) {
  const s = symbol.trim();
  if (/^\^/.test(s)) return "index";
  if (/^[a-z]{6}$/i.test(s) && !s.includes(".")) return "fx";
  if (/\./.test(s)) return "stock";
  if (/^[A-Z0-9]{2,5}$/.test(s)) return "crypto";
  return "stock";
}
