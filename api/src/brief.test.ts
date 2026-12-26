import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCard, flagsFor, sortCards } from "./brief.ts";

const stock = { symbol: "AAA", name: "A", sector: "S" };
const day = (i: number, close = 100, volume = 1000) =>
  ({ date: `2026-01-${String(i).padStart(2, "0")}`, close, volume });
const history = (close: number, volume = 1000) =>
  [...Array.from({ length: 20 }, (_, i) => day(i + 1)), day(21, close, volume)];
const labels = (...a: Parameters<typeof flagsFor>) => flagsFor(...a).map((f) => f.label);

test("calculates facts from the previous 20 days only", () => {
  const c = buildCard(stock, history(103, 2500).reverse(), "2026-01-21");
  assert.deepEqual([c.dayChangePct, c.volumeRatio, c.high20, c.low20], [3, 2.5, 100, 100]);
  assert.equal(c.sentence, "AAA closed at ₹103.00, up 3.00%, on 2.5 times its 20-day average volume.");
});
test("move thresholds, both directions", () => {
  for (const s of [1, -1]) {
    assert.deepEqual(labels(1.99 * s, 1, 10, 10, 10), []);
    assert.deepEqual(labels(2 * s, 1, 10, 10, 10), ["Notable move"]);
    assert.deepEqual(labels(5 * s, 1, 10, 10, 10), ["Large move"]);
  }
});
test("volume spike and new high/low", () => {
  assert.deepEqual(labels(0, 2, 11, 10, 9), ["Volume spike", "New 20-day high"]);
  assert.deepEqual(labels(0, 1.99, 8, 10, 9), ["New 20-day low"]);
});
test("needs 21 trading days", () => {
  const c = buildCard(stock, history(150).slice(1), "2026-01-21");
  assert.equal(c.status, "not_enough_history");
  assert.deepEqual(c.flags, []);
});
test("orders by level, then size of change", () => {
  const card = (symbol: string, close: number) => buildCard({ ...stock, symbol }, history(close), "2026-01-21");
  const sorted = sortCards([card("NONE", 100), card("CAUTION", 103), card("SMALL", 106), card("BIG", 90)]);
  assert.deepEqual(sorted.map((c) => c.symbol), ["BIG", "SMALL", "CAUTION", "NONE"]);
});
