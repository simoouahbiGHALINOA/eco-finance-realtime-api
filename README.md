# eco-finance-realtime-api

A small in-memory HTTP API for publishing and polling portfolio valuation snapshots.

## What it does

`POST /portfolio-snapshots` validates a portfolio label, currency, total and cash values in integer minor units, and a canonical UTC capture timestamp. A later snapshot replaces the previous snapshot for that portfolio and receives a monotonically increasing revision. `GET /portfolio-snapshots` returns the latest snapshots in stable portfolio-ID order; `GET /health` is a liveness check.

The service is read-only with respect to financial actions and stores data only in process memory. Sample snapshots are synthetic. It does not accept credentials, make trades, process payments, or provide individualized investment or credit advice.

## Run and validate

```powershell
npm ci
npm run check
npm run build
npm test
npm start
```

The API binds to `127.0.0.1:4173` by default; set `PORT` to choose another port.

See the [architecture](docs/architecture.md) and [project overview](docs/index.html).
