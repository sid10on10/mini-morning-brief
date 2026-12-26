import { useCallback, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./styles.css";

const API = import.meta.env.VITE_API_URL ?? "http://localhost:4000";
type Instrument = { symbol: string; name: string };
type Card = Instrument & {
  status: string; close: number | null; dayChangePct: number | null; volumeRatio: number | null;
  high20: number | null; low20: number | null; sentence: string; flags: { label: string; level: string }[];
};

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(API + path, { headers: { "Content-Type": "application/json" }, ...init });
  const body = res.status === 204 ? null : await res.json();
  if (!res.ok) throw new Error(body?.error ?? "Request failed");
  return body as T;
}
function useLoad<T>(path: string) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const reload = useCallback(() => {
    api<T>(path).then((d) => { setData(d); setError(""); }).catch((e) => setError(e.message));
  }, [path]);
  useEffect(reload, [reload]);
  return { data, error, setError, reload };
}
const num = (n: number | null, suffix = "") =>
  n === null ? "–" : n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + suffix;

function Watchlist() {
  const all = useLoad<Instrument[]>("/instruments");
  const mine = useLoad<Instrument[]>("/watchlist");
  const change = (path: string, init: RequestInit) =>
    api(path, init).then(mine.reload).catch((e) => mine.setError(e.message));
  const watched = new Set(mine.data?.map((s) => s.symbol));
  const error = all.error || mine.error;
  if (error) return <p role="alert">{error}</p>;
  if (!all.data || !mine.data) return <p>Loading stocks…</p>;
  return <ul className="list">{all.data.map((s) => (
    <li key={s.symbol}>
      <span><b>{s.symbol}</b><small>{s.name}</small></span>
      <button onClick={() => watched.has(s.symbol)
        ? change(`/watchlist/${s.symbol}`, { method: "DELETE" })
        : change("/watchlist", { method: "POST", body: JSON.stringify({ symbol: s.symbol }) })}>
        {watched.has(s.symbol) ? "Remove" : "Add"}
      </button>
    </li>))}</ul>;
}

function Brief() {
  const { data, error } = useLoad<{ date: string; cards: Card[] }>("/brief");
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p>Loading brief…</p>;
  const asOf = new Date(data.date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return <>
    <h2>Data as of {asOf}</h2>
    {!data.cards.length && <p>Your watchlist is empty. <a href="#watchlist">Add stocks</a>.</p>}
    <div className="cards">{data.cards.map((c) => (
      <article key={c.symbol} className={c.flags[0]?.level}>
        <h3>{c.symbol}</h3><small>{c.name}</small>
        <p>{c.sentence}</p>
        <dl>
          <dt>Close</dt><dd>{c.close === null ? "–" : "₹" + num(c.close)}</dd>
          <dt>Day change</dt><dd>{num(c.dayChangePct, "%")}</dd>
          <dt>Volume ratio</dt><dd>{num(c.volumeRatio, "×")}</dd>
          <dt>20-day high / low</dt><dd>{num(c.high20)} / {num(c.low20)}</dd>
        </dl>
        {c.flags.map((f) => <span key={f.label} className={`flag ${f.level}`}>{f.label}</span>)}
      </article>))}</div>
  </>;
}

function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const onChange = () => setHash(location.hash);
    addEventListener("hashchange", onChange);
    return () => removeEventListener("hashchange", onChange);
  }, []);
  const editing = hash === "#watchlist";
  return <main>
    <header>
      <h1>Mini Morning Brief</h1>
      <nav>
        <a href="#brief" aria-current={!editing}>Brief</a>
        <a href="#watchlist" aria-current={editing}>Watchlist</a>
      </nav>
    </header>
    {editing ? <Watchlist /> : <Brief />}
  </main>;
}
createRoot(document.getElementById("root")!).render(<App />);
