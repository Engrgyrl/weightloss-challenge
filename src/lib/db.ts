import { mkdir, readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { PGlite } from "@electric-sql/pglite";
import type pg from "pg";

// Read these when a query runs. The published server receives them at runtime,
// and a value captured while the module first loads can be empty.
function databaseUrl(): string {
  return process.env.DATABASE_URL?.trim() ?? "";
}

function published(): boolean {
  return (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
}

const cache = globalThis as unknown as { dbPool?: pg.Pool; dbLocal?: Promise<PGlite> };

export type QueryFn = <T = Record<string, unknown>>(text: string, params?: unknown[]) => Promise<T[]>;

async function pool(): Promise<pg.Pool> {
  // Loaded only when the hosted database is in use. A static import of the local
  // database engine runs while the API route loads, and a failure there returns
  // an empty 500 before the route can answer.
  const { default: pg } = await import("pg");
  cache.dbPool ??= new pg.Pool({ connectionString: databaseUrl(), max: 5 });
  return cache.dbPool;
}

export async function sql<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  if (databaseUrl() !== "") {
    return (await (await pool()).query(text, params)).rows as T[];
  }
  const building =
    process.env.npm_lifecycle_event === "build" || process.env.NEXT_PHASE === "phase-production-build";
  if (published() && !building) {
    throw new Error("DATABASE_URL is not set: declare the database in cursor-app.json and publish again");
  }
  cache.dbLocal ??= startLocal().catch((error: unknown) => {
    cache.dbLocal = undefined;
    throw error;
  });
  return (await (await cache.dbLocal).query<T>(text, params)).rows;
}

export async function withTransaction<T>(fn: (query: QueryFn) => Promise<T>): Promise<T> {
  if (databaseUrl() !== "") {
    const client = await (await pool()).connect();
    const query: QueryFn = async (text, params = []) => (await client.query(text, params)).rows;
    try {
      await client.query("begin");
      const result = await fn(query);
      await client.query("commit");
      return result;
    } catch (error) {
      await client.query("rollback").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }
  const building =
    process.env.npm_lifecycle_event === "build" || process.env.NEXT_PHASE === "phase-production-build";
  if (published() && !building) {
    throw new Error("DATABASE_URL is not set: declare the database in cursor-app.json and publish again");
  }
  cache.dbLocal ??= startLocal().catch((error: unknown) => {
    cache.dbLocal = undefined;
    throw error;
  });
  const db = await cache.dbLocal;
  return db.transaction(async (tx) => {
    const query: QueryFn = async (text, params = []) => (await tx.query(text, params)).rows as never;
    return fn(query);
  });
}

function localDataDir(): string | undefined {
  const configured = process.env.CHALLENGE_DATA_DIR?.trim() ?? "";
  if (configured !== "") return configured;
  if (process.env.NODE_ENV === "production") return undefined;
  return ".pglite";
}

function migrationsDir(): string {
  const configured = process.env.CHALLENGE_MIGRATIONS_DIR?.trim() ?? "";
  return configured !== "" ? configured : "migrations";
}

async function startLocal(): Promise<PGlite> {
  const { PGlite } = await import("@electric-sql/pglite");
  const dataDir = localDataDir();
  if (dataDir) await mkdir(dataDir, { recursive: true });
  const db = new PGlite(dataDir);
  try {
    await db.exec("create table if not exists schema_migrations (name text primary key)");
    const done = new Set(
      (await db.query<{ name: string }>("select name from schema_migrations")).rows.map((r) => r.name),
    );
    const migrationRoot = migrationsDir();
    const files = (await readdir(migrationRoot).catch(() => [])).filter((f) => f.endsWith(".sql")).sort();
    for (const file of files.filter((f) => !done.has(f))) {
      const migration = await readFile(path.join(migrationRoot, file), "utf8");
      await db.transaction(async (tx) => {
        await tx.exec(migration);
        await tx.query("insert into schema_migrations (name) values ($1)", [file]);
      });
    }
    return db;
  } catch (error) {
    await db.close().catch(() => undefined);
    throw error;
  }
}
