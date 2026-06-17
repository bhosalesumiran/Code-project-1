// Run with: node --test
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCoinbaseSpot, parseStooqCsv, nextSimulatedPrice } from "../lib/quotes.js";
import { classifySymbol } from "../symbols.js";

test("parses a Coinbase spot price payload", () => {
  assert.equal(parseCoinbaseSpot({ data: { base: "BTC", currency: "USD", amount: "65000.12" } }), 65000.12);
});

test("rejects malformed or non-positive Coinbase payloads", () => {
  assert.equal(parseCoinbaseSpot({}), null);
  assert.equal(parseCoinbaseSpot({ data: { amount: "0" } }), null);
  assert.equal(parseCoinbaseSpot({ data: { amount: "nope" } }), null);
});

test("parses a Stooq CSV quote, keeping close and open", () => {
  const csv = "Symbol,Date,Time,Open,High,Low,Close\nAAPL.US,2026-06-17,22:00:01,208.50,211.20,207.90,210.42";
  assert.deepEqual(parseStooqCsv(csv), { price: 210.42, open: 208.5 });
});

test("returns null for a Stooq row with no data", () => {
  const csv = "Symbol,Date,Time,Open,High,Low,Close\nXYZ.US,N/D,N/D,N/D,N/D,N/D,N/D";
  assert.equal(parseStooqCsv(csv), null);
});

test("simulated walk stays within the volatility band and is deterministic", () => {
  // rand=1 -> max upward move; rand=0 -> max downward move.
  assert.equal(nextSimulatedPrice(100, 0.01, () => 1), 101);
  assert.equal(nextSimulatedPrice(100, 0.01, () => 0), 99);
  // mid value (0.5) leaves the price unchanged
  assert.equal(nextSimulatedPrice(100, 0.01, () => 0.5), 100);
});

test("simulated walk never goes to zero or below", () => {
  assert.ok(nextSimulatedPrice(0.02, 0.9, () => 0) >= 0.01);
});

test("classifySymbol routes tickers to the right provider", () => {
  assert.equal(classifySymbol("BTC"), "crypto");
  assert.equal(classifySymbol("aapl.us"), "stock");
  assert.equal(classifySymbol("^spx"), "index");
  assert.equal(classifySymbol("eurusd"), "fx");
});
