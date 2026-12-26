import cors from "cors";
import express, { type Request, type Response, type NextFunction } from "express";
import pg from "pg";
import { buildCard, sortCards, type Day, type Instrument } from "./brief.js";

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const app = express();
app.use(cors({ origin: process.env.CORS_ORIGIN }), express.json());

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
type Handler = (req: Request, res: Response) => Promise<unknown>;
const handle = (fn: Handler) => (req: Request, res: Response, next: NextFunction) => fn(req, res).catch(next);

const rows = async <T>(sql: string, params: unknown[] = []) => (await db.query(sql, params)).rows as T[];
const watchlist = () =>
  rows<Instrument>("SELECT i.* FROM watchlist w JOIN instruments i USING (symbol) ORDER BY symbol");

function parseSymbol(value: unknown) {
  if (typeof value !== "string" || !value.trim()) throw new HttpError(400, "symbol is required");
  return value.trim().toUpperCase();
}
const isDate = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);

app.get("/instruments", handle(async (_req, res) => res.json(await rows("SELECT * FROM instruments ORDER BY symbol"))));
app.get("/watchlist", handle(async (_req, res) => res.json(await watchlist())));
app.post("/watchlist", handle(async (req, res) => {
  const symbol = parseSymbol(req.body?.symbol);
  const known = await rows("SELECT 1 FROM instruments WHERE symbol = $1", [symbol]);
  if (!known.length) throw new HttpError(404, `Unknown symbol: ${symbol}`);
  const added = await db.query("INSERT INTO watchlist VALUES ($1) ON CONFLICT DO NOTHING", [symbol]);
  if (!added.rowCount) throw new HttpError(409, `${symbol} is already on the watchlist`);
  res.status(201).json({ symbol });
}));
app.delete("/watchlist/:symbol", handle(async (req, res) => {
  const symbol = parseSymbol(req.params.symbol);
  const removed = await db.query("DELETE FROM watchlist WHERE symbol = $1", [symbol]);
  if (!removed.rowCount) throw new HttpError(404, `${symbol} is not on the watchlist`);
  res.status(204).end();
}));
app.get("/brief", handle(async (req, res) => {
  let date = req.query.date;
  if (date === undefined) {
    date = (await rows<{ d: string | null }>("SELECT max(date)::text AS d FROM prices"))[0].d ?? undefined;
    if (!date) throw new HttpError(404, "No price data has been imported");
  }
  if (!isDate(date)) throw new HttpError(400, "date must be a real date in YYYY-MM-DD format");
  if (!(await rows("SELECT 1 FROM prices WHERE date = $1 LIMIT 1", [date])).length)
    throw new HttpError(404, `No data for ${date}`);
  const stocks = await watchlist();
  const prices = await rows<Day & { symbol: string }>(
    `SELECT symbol, date::text, close::float8, volume::float8 FROM prices
     WHERE symbol = ANY($1) AND date <= $2`, [stocks.map((s) => s.symbol), date]);
  const cards = stocks.map((s) => buildCard(s, prices.filter((p) => p.symbol === s.symbol), date as string));
  res.json({ date, cards: sortCards(cards) });
}));

app.use((_req, res) => { res.status(404).json({ error: "Not found" }); });
app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
  const status = err.status ?? 500;
  if (status === 500) console.error(err);
  res.status(status).json({ error: status === 500 ? "Internal server error" : err.message });
});
// On Vercel the exported app is wrapped as a serverless function; locally it listens on PORT.
if (!process.env.VERCEL) app.listen(Number(process.env.PORT ?? 4000), () => console.log("API ready"));

export default app;
