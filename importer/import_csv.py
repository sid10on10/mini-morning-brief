import csv, logging, os, sys
from datetime import date
from decimal import Decimal
import psycopg

log = logging.getLogger("import")

def parse(row):
    """Return a clean row, or raise ValueError explaining why it is invalid."""
    text = {k: (row.get(k) or "").strip() for k in ("date", "symbol", "name", "sector")}
    if not all(text.values()):
        raise ValueError("missing text field")
    day = date.fromisoformat(text["date"])
    try:
        o, h, l, c = (Decimal(row[k].strip()) for k in ("open", "high", "low", "close"))
        volume = int(row["volume"].strip())
    except (ArithmeticError, ValueError, AttributeError, KeyError):
        raise ValueError("missing or non-numeric price/volume")
    if not all(p.is_finite() and p > 0 for p in (o, h, l, c)):
        raise ValueError("price must be positive")
    if volume < 0:
        raise ValueError("negative volume")
    if not (l <= min(o, c) and max(o, c) <= h):
        raise ValueError("open/close outside low-high range")
    return (text["symbol"].upper(), day, o, h, l, c, volume), (text["symbol"].upper(), text["name"], text["sector"])

def load(path):
    prices, instruments = {}, {}
    with open(path, newline="", encoding="utf-8-sig") as f:
        for line, row in enumerate(csv.DictReader(f), start=2):
            try:
                price, instrument = parse(row)
            except ValueError as e:
                log.warning("line %d skipped: %s: %s", line, e, row)
                continue
            key = price[:2]
            if key in prices:
                kind = "exact duplicate" if prices[key] == price else "conflicting duplicate (first row kept)"
                log.warning("line %d skipped: %s %s", line, kind, key)
                continue
            prices[key] = price
            instruments.setdefault(instrument[0], instrument)
    return list(instruments.values()), list(prices.values())

def main(path):
    instruments, prices = load(path)
    with psycopg.connect(os.environ["DATABASE_URL"]) as conn, conn.cursor() as cur:
        cur.executemany("""INSERT INTO instruments VALUES (%s,%s,%s)
            ON CONFLICT (symbol) DO UPDATE SET name=EXCLUDED.name, sector=EXCLUDED.sector""", instruments)
        cur.executemany("""INSERT INTO prices VALUES (%s,%s,%s,%s,%s,%s,%s)
            ON CONFLICT (symbol,date) DO UPDATE SET open=EXCLUDED.open, high=EXCLUDED.high,
            low=EXCLUDED.low, close=EXCLUDED.close, volume=EXCLUDED.volume""", prices)
    log.info("loaded %d instruments, %d prices", len(instruments), len(prices))

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
    main(sys.argv[1])
