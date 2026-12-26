-- Up Migration
CREATE TABLE instruments (symbol text PRIMARY KEY, name text NOT NULL, sector text NOT NULL);
CREATE TABLE prices (
  symbol text NOT NULL REFERENCES instruments,
  date date NOT NULL,
  open numeric(14,2) NOT NULL, high numeric(14,2) NOT NULL,
  low numeric(14,2) NOT NULL, close numeric(14,2) NOT NULL CHECK (close > 0),
  volume bigint NOT NULL CHECK (volume >= 0),
  PRIMARY KEY (symbol, date)
);
CREATE TABLE watchlist (symbol text PRIMARY KEY REFERENCES instruments);
-- Down Migration
DROP TABLE watchlist, prices, instruments;
