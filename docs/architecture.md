# Architecture

## Snapshot store

`validateSnapshot` enforces an exact schema, portfolio ID bounds, uppercase currency, safe non-negative integer total/cash values, cash not exceeding total, and canonical UTC ISO capture time. `PortfolioSnapshotStore` keeps one latest snapshot per portfolio in process memory, rejects stale timestamps, and issues monotonic in-process revisions.

## HTTP surface

- `GET /health` reports liveness.
- `GET /portfolio-snapshots` returns a stable portfolio-ID-sorted snapshot list.
- `POST /portfolio-snapshots` validates and publishes a synthetic snapshot.

No disk or external system is written. Restarting the process clears state. This API models operational snapshot delivery only; it has no trade, payment, credential, or advice endpoints.
