import { afterEach, describe, expect, it, vi } from "vitest";

const query = vi.fn();
vi.mock("@/lib/db", () => ({ getPool: () => ({ query }) }));
const statfs = vi.fn();
vi.mock("node:fs/promises", () => ({ statfs }));
const mem = { free: 4, total: 10 };
vi.mock("node:os", () => ({ default: { freemem: () => mem.free, totalmem: () => mem.total, loadavg: () => [0.42, 0, 0], cpus: () => [{}, {}] } }));

const { databaseCheck } = await import("@/lib/checks/database");
const { serverCheck } = await import("@/lib/checks/server");
const MB = 1024 * 1024;

afterEach(() => { vi.unstubAllEnvs(); query.mockReset(); });

describe("infra checks", () => {
  it("databaseMeasuresStorageAndConnections", async () => {
    query.mockResolvedValue({ rows: [{ bytes: 512 * MB, conns: 7, max_conns: 20 }] });
    const r = await databaseCheck.run();
    expect(r.values).toEqual({ storage: 50, connections: 35 });
    expect(r.detail).toMatch(/^512 Mo sur 1\s024, 7 connexions sur 20$/);
    vi.stubEnv("DB_STORAGE_LIMIT_MB", "5120");
    expect((await databaseCheck.run()).values.storage).toBe(10);
  });

  it("serverMeasuresDiskAndMemory", async () => {
    statfs.mockResolvedValue({ blocks: 100, bavail: 39 });
    expect(await serverCheck.run()).toEqual({ values: { disk: 61, memory: 40 }, detail: "charge 0,4 sur 2 processeurs" });
  });
});
