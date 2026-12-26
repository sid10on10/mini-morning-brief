# Mini Morning Brief

## Run
`docker compose up` (the sample CSV is in `data/`), then open http://localhost:5173 (API on :4000).

Tests: `cd api && npm install && npm test`. Re-run the import: `docker compose run --rm import`.

## Layout
`importer/` Python import · `db/migrations/` schema · `api/src/brief.ts` rules (pure) · `api/src/server.ts` HTTP · `web/` React

## Deploy
- Database: create a Neon Postgres. With `DATABASE_URL` set, run `npm run migrate` in `api/`, then the importer.
- API: Render web service, root `api`, build `npm install`, start `npm start`; set `DATABASE_URL`, `CORS_ORIGIN` (the Vercel URL).
- Web: Vercel, root `web`, set `VITE_API_URL` (the Render URL).

## Bad rows
Skipped and logged with line number and reason: missing fields, invalid date, non-numeric or non-positive price, negative volume, open/close outside low-high. Exact duplicates are skipped; for conflicting duplicates the first row wins. Bad values are never repaired, because a guessed price would produce false flags. Re-imports upsert on (symbol, date).

In the sample file, 4 of 445 rows are skipped (441 loaded):
- Line 145: BHARATCHEM, empty volume
- Line 153: ALPHAENG 2026-11-04, exact duplicate
- Line 322: CORALBANK, impossible date 2026-13-01
- Line 395: EVERGREENFMCG, close of -5

## Decisions
- The brief engine has no database or HTTP code, so it is easy to test.
- "Previous 20 days" means that stock's own trading rows.
- A stock with no trade on the date shows that, with no flags.
- Volume ratio is omitted if average volume is zero.
- Express instead of NestJS: five routes do not need its structure.

## Next
API integration and importer tests, date picker, CI.

## Time spent
2 days
