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
  it("databaseRedNearStorageOrConnectionLimit", async () => {
    query.mockResolvedValue({ rows: [{ bytes: 312 * MB, conns: 7, max_conns: 20 }] });
    expect(await databaseCheck.run()).toMatchObject({ status: "green", value: expect.stringMatching(/^312 Mo sur 1\s024 Mo$/) });
    query.mockResolvedValue({ rows: [{ bytes: 900 * MB, conns: 7, max_conns: 20 }] });
    expect((await databaseCheck.run()).status).toBe("red");
    query.mockResolvedValue({ rows: [{ bytes: 10 * MB, conns: 16, max_conns: 20 }] });
    expect((await databaseCheck.run()).status).toBe("red");
    vi.stubEnv("DB_STORAGE_LIMIT_MB", "5120");
    query.mockResolvedValue({ rows: [{ bytes: 900 * MB, conns: 1, max_conns: 20 }] });
    expect(await databaseCheck.run()).toMatchObject({ status: "green", value: expect.stringMatching(/^900 Mo sur 5\s120 Mo$/) });
  });

  it("serverRedOnFullDiskOrLowMemory", async () => {
    statfs.mockResolvedValue({ blocks: 100, bavail: 39 });
    mem.free = 4;
    expect(await serverCheck.run()).toMatchObject({ status: "green", detail: expect.stringMatching(/charge 0,4 sur 2 processeurs$/) });
    statfs.mockResolvedValue({ blocks: 100, bavail: 10 });
    expect((await serverCheck.run()).status).toBe("red");
    statfs.mockResolvedValue({ blocks: 100, bavail: 50 });
    mem.free = 0.5;
    expect((await serverCheck.run()).status).toBe("red");
  });
});
