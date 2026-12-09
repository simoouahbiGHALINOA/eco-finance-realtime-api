import { createServer, IncomingMessage, ServerResponse } from "node:http";
import { fileURLToPath } from "node:url";
import path from "node:path";

const port = Number(process.env.PORT ?? 4173);
const MAX_BODY_BYTES = 16_384;
const CURRENCY = /^[A-Z]{3}$/;
const SNAPSHOT_FIELDS = ["capturedAt", "cashMinor", "currency", "portfolioId", "valuationMinor"];

export interface PortfolioSnapshotInput {
  portfolioId: string;
  currency: string;
  valuationMinor: number;
  cashMinor: number;
  capturedAt: string;
}

export interface PortfolioSnapshot extends PortfolioSnapshotInput {
  synthetic: true;
  revision: number;
}

export function validateSnapshot(input: unknown): PortfolioSnapshotInput {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("snapshot must be an object");
  }
  const record = input as Record<string, unknown>;
  if (Object.keys(record).sort().join(",") !== SNAPSHOT_FIELDS.join(",")) {
    throw new TypeError("snapshot must contain exactly the documented fields");
  }
  const portfolioId = typeof record.portfolioId === "string" ? record.portfolioId.trim() : "";
  const currency = record.currency;
  const valuationMinor = record.valuationMinor;
  const cashMinor = record.cashMinor;
  const capturedAt = record.capturedAt;
  if (!portfolioId || portfolioId.length > 100) throw new TypeError("portfolioId must be 1-100 characters");
  if (typeof currency !== "string" || !CURRENCY.test(currency)) {
    throw new TypeError("currency must be three uppercase letters");
  }
  if (!Number.isSafeInteger(valuationMinor) || (valuationMinor as number) < 0) {
    throw new TypeError("valuationMinor must be a non-negative safe integer");
  }
  if (!Number.isSafeInteger(cashMinor) || (cashMinor as number) < 0) {
    throw new TypeError("cashMinor must be a non-negative safe integer");
  }
  if ((cashMinor as number) > (valuationMinor as number)) {
    throw new RangeError("cashMinor cannot exceed valuationMinor");
  }
  if (typeof capturedAt !== "string" ||
      !Number.isFinite(Date.parse(capturedAt)) ||
      new Date(capturedAt).toISOString() !== capturedAt) {
    throw new TypeError("capturedAt must be a canonical UTC ISO timestamp");
  }
  return {
    portfolioId,
    currency,
    valuationMinor: valuationMinor as number,
    cashMinor: cashMinor as number,
    capturedAt
  };
}

export class PortfolioSnapshotStore {
  private readonly snapshots = new Map<string, PortfolioSnapshot>();
  private revision = 0;

  publish(input: unknown): PortfolioSnapshot {
    const snapshot = validateSnapshot(input);
    const existing = this.snapshots.get(snapshot.portfolioId);
    if (existing && snapshot.currency !== existing.currency) {
      throw new TypeError("currency cannot change for an existing portfolio snapshot");
    }
    if (existing && snapshot.capturedAt <= existing.capturedAt) {
      throw new RangeError("capturedAt must be later than the previous portfolio snapshot");
    }
    this.revision += 1;
    const published: PortfolioSnapshot = { ...snapshot, synthetic: true, revision: this.revision };
    this.snapshots.set(snapshot.portfolioId, published);
    return { ...published };
  }

  list(): PortfolioSnapshot[] {
    return [...this.snapshots.values()]
      .sort((left, right) => left.portfolioId < right.portfolioId ? -1 : left.portfolioId > right.portfolioId ? 1 : 0)
      .map((snapshot) => ({ ...snapshot }));
  }
}

function send(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  let text = "";
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new RangeError("request body is too large");
    text += chunk;
  }
  return JSON.parse(text) as unknown;
}

export function createApp() {
  const store = new PortfolioSnapshotStore();
  return createServer(async (request, response) => {
    try {
      if (request.method === "GET" && request.url === "/health") {
        return send(response, 200, { status: "ok", service: "eco-finance-realtime-api" });
      }
      if (request.method === "GET" && request.url === "/portfolio-snapshots") {
        return send(response, 200, { synthetic: true, snapshots: store.list() });
      }
      if (request.method === "POST" && request.url === "/portfolio-snapshots") {
        return send(response, 201, store.publish(await readJson(request)));
      }
      send(response, 404, { error: "not found" });
    } catch (error) {
      const status = error instanceof RangeError ? 409 : 400;
      send(response, status, { error: error instanceof Error ? error.message : "invalid request" });
    }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  createApp().listen(port, "127.0.0.1", () => console.log(`eco-finance-realtime-api listening on http://127.0.0.1:${port}`));
}
