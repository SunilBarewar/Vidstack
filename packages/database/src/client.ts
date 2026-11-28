import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client.js";

export type Database = PrismaClient;

export interface ConnectDatabaseOptions {
  /** Postgres connection string. Defaults to `process.env.DATABASE_URL`. */
  url?: string;
}

/**
 * The client is cached on `globalThis` so that dev servers with hot reload
 * (which re-evaluate modules) keep reusing one client and one connection pool
 * instead of opening a new one on every reload.
 */
const globalForDatabase = globalThis as typeof globalThis & {
  vidstackDatabase?: PrismaClient;
};

function getClient(url?: string): PrismaClient {
  const existing = globalForDatabase.vidstackDatabase;
  if (existing) return existing;

  const connectionString = url ?? process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "@vidstack/database: DATABASE_URL is not set. Set it in the environment or call connectDatabase({ url }) first.",
    );
  }

  const client = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  globalForDatabase.vidstackDatabase = client;
  return client;
}

/**
 * The shared database client. Import it anywhere and query directly:
 *
 *   import { db } from "@vidstack/database";
 *   await db.user.findMany();
 *
 * The underlying client is created on first use and connects on the first
 * query, so importing this never opens a connection or throws.
 */
export const db: Database = new Proxy({} as Database, {
  get(_target, property) {
    const client = getClient();
    const value: unknown = Reflect.get(client, property, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
  has(_target, property) {
    return Reflect.has(getClient(), property);
  },
});

/**
 * Optional. Connects eagerly so an app fails at startup, not on its first
 * query, when the database is unreachable. Pass `url` to use a connection
 * string other than DATABASE_URL; it only applies if nothing has used `db` yet.
 */
export async function connectDatabase(options: ConnectDatabaseOptions = {}): Promise<Database> {
  const client = getClient(options.url);
  await client.$connect();
  return db;
}

/** Closes the shared client. The next use of `db` opens a new one. */
export async function disconnectDatabase(): Promise<void> {
  const client = globalForDatabase.vidstackDatabase;
  globalForDatabase.vidstackDatabase = undefined;
  await client?.$disconnect();
}
