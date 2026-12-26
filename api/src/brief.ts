export type Day = { date: string; close: number; volume: number };
export type Instrument = { symbol: string; name: string; sector: string };
export type Level = "critical" | "caution" | "info";
export type Flag = { label: string; level: Level };
export type Card = Instrument & {
  status: "ok" | "not_enough_history" | "not_traded";
  close: number | null; dayChangePct: number | null; volumeRatio: number | null;
  high20: number | null; low20: number | null; flags: Flag[]; sentence: string;
};

const WINDOW = 20;
const rank: Record<Level, number> = { critical: 3, caution: 2, info: 1 };
// Removes floating-point noise so an exact 2% or 5% move meets its threshold.
const clean = (n: number) => Number(n.toFixed(8));
const money = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function flagsFor(change: number, ratio: number | null, close: number, high: number, low: number): Flag[] {
  const flags: Flag[] = [];
  const size = Math.abs(change);
  if (size >= 5) flags.push({ label: "Large move", level: "critical" });
  else if (size >= 2) flags.push({ label: "Notable move", level: "caution" });
  if (ratio !== null && ratio >= 2) flags.push({ label: "Volume spike", level: "caution" });
  if (close > high) flags.push({ label: "New 20-day high", level: "info" });
  if (close < low) flags.push({ label: "New 20-day low", level: "info" });
  return flags;
}

function sentenceFor(symbol: string, close: number, change: number, ratio: number | null) {
  const pct = Math.abs(change).toFixed(2);
  const move = pct === "0.00" ? "unchanged" : `${change > 0 ? "up" : "down"} ${pct}%`;
  const volume = ratio === null ? "" : `, on ${ratio.toFixed(1)} times its 20-day average volume`;
  return `${symbol} closed at ₹${money(close)}, ${move}${volume}.`;
}

/** history: this stock's trading days, in any order. */
export function buildCard(instrument: Instrument, history: Day[], date: string): Card {
  const days = history.filter((d) => d.date <= date).sort((a, b) => a.date.localeCompare(b.date));
  const today = days.at(-1);
  const empty = { ...instrument, close: null, dayChangePct: null, volumeRatio: null, high20: null, low20: null, flags: [] };
  if (!today || today.date !== date)
    return { ...empty, status: "not_traded", sentence: `${instrument.symbol} has no trade on this date.` };
  if (days.length < WINDOW + 1)
    return { ...empty, status: "not_enough_history", close: today.close, sentence: "Not enough history" };

  const previous = days.slice(-(WINDOW + 1), -1);
  const change = clean(((today.close - previous.at(-1)!.close) / previous.at(-1)!.close) * 100);
  const average = previous.reduce((sum, d) => sum + d.volume, 0) / WINDOW;
  const ratio = average > 0 ? clean(today.volume / average) : null;
  const closes = previous.map((d) => d.close);
  const high20 = Math.max(...closes);
  const low20 = Math.min(...closes);
  return {
    ...instrument, status: "ok", close: today.close, dayChangePct: change, volumeRatio: ratio, high20, low20,
    flags: flagsFor(change, ratio, today.close, high20, low20),
    sentence: sentenceFor(instrument.symbol, today.close, change, ratio),
  };
}

const topRank = (c: Card) => Math.max(0, ...c.flags.map((f) => rank[f.level]));
export const sortCards = (cards: Card[]) =>
  [...cards].sort((a, b) =>
    topRank(b) - topRank(a) ||
    Math.abs(b.dayChangePct ?? 0) - Math.abs(a.dayChangePct ?? 0) ||
    a.symbol.localeCompare(b.symbol));
