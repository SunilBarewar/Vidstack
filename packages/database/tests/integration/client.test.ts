import { afterAll, describe, expect, it } from "vitest";
import { connectDatabase, db, disconnectDatabase } from "../../src/client.js";

describe("db (Postgres)", () => {
  afterAll(async () => {
    await disconnectDatabase();
  });

  it("connects eagerly", async () => {
    await expect(connectDatabase()).resolves.toBe(db);
  });

  it("runs a query", async () => {
    const rows = await db.$queryRaw<{ ok: number }[]>`select 1 as ok`;
    expect(rows).toEqual([{ ok: 1 }]);
  });

  it("runs a transaction", async () => {
    const [a, b] = await db.$transaction([
      db.$queryRaw<{ n: number }[]>`select 1 as n`,
      db.$queryRaw<{ n: number }[]>`select 2 as n`,
    ]);
    expect([a, b]).toEqual([[{ n: 1 }], [{ n: 2 }]]);
  });

  it("reconnects after disconnect", async () => {
    await disconnectDatabase();
    const rows = await db.$queryRaw<{ ok: number }[]>`select 1 as ok`;
    expect(rows).toEqual([{ ok: 1 }]);
  });
});
