import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createApp, PortfolioSnapshotStore, validateSnapshot } from "../dist/server.js";

const snapshot = {
  portfolioId: "sample-portfolio",
  currency: "USD",
  valuationMinor: 125_000,
  cashMinor: 25_000,
  capturedAt: "2026-05-04T12:00:00.000Z"
};

test("publishes deterministic synthetic snapshots with monotonic revisions", () => {
  const store = new PortfolioSnapshotStore();
  assert.equal(store.publish(snapshot).revision, 1);
  const next = store.publish({ ...snapshot, valuationMinor: 126_000, capturedAt: "2026-05-04T12:01:00.000Z" });
  assert.equal(next.revision, 2);
  assert.equal(store.list()[0].valuationMinor, 126_000);
});

test("rejects inconsistent values, malformed timestamps, and stale snapshots", () => {
  assert.throws(() => validateSnapshot({ ...snapshot, cashMinor: 130_000 }), /cannot exceed/);
  assert.throws(() => validateSnapshot({ ...snapshot, capturedAt: "yesterday" }), /canonical UTC/);
  const store = new PortfolioSnapshotStore();
  store.publish(snapshot);
  assert.throws(() => store.publish(snapshot), /later than the previous/);
  assert.throws(() => store.publish({
    ...snapshot,
    currency: "EUR",
    capturedAt: "2026-05-04T12:01:00.000Z"
  }), /currency cannot change/);
});

test("HTTP API lists read-only snapshots and reports invalid input", async (t) => {
  const server = createApp().listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  const response = await fetch(`${baseUrl}/portfolio-snapshots`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(snapshot)
  });
  assert.equal(response.status, 201);
  assert.equal((await response.json()).synthetic, true);
  const invalid = await fetch(`${baseUrl}/portfolio-snapshots`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...snapshot, password: "not-accepted" })
  });
  assert.equal(invalid.status, 400);
});
