// Portable replacement for the Cloudflare D1 binding used by v182.
//
// The original code talks to `env.DB` through D1's prepare/bind/first/all/run/batch
// API. This module provides the same surface on top of Node's built-in SQLite
// (node:sqlite), so every query, unique index and optimistic-revision guard in
// db/*.ts runs unchanged. A new, empty database is initialised once from
// sql/fresh-install.sql (14 tables + the exported v182 configuration).
import { DatabaseSync, type StatementSync } from "node:sqlite";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";

type Value = null | number | bigint | string | Uint8Array;
export type D1Meta = { changes: number; last_row_id: number; duration: number };
export type D1Result<T = Record<string, unknown>> = { success: true; results: T[]; meta: D1Meta };

function normalize(args: unknown[]): Value[] {
  return args.map((v) => {
    if (v === undefined) throw new TypeError("D1_TYPE_ERROR: undefined cannot be bound");
    if (typeof v === "boolean") return v ? 1 : 0;
    return v as Value;
  });
}

// node:sqlite yields null-prototype rows; D1 yields ordinary objects, which React
// can serialise to client components. Normalise every row.
const plain = <T>(row: unknown): T => ({ ...(row as object) }) as T;

export class SqliteStatement {
  constructor(private readonly owner: SqliteD1, readonly sql: string, readonly args: Value[] = []) {}

  bind(...args: unknown[]) {
    return new SqliteStatement(this.owner, this.sql, normalize(args));
  }

  private stmt(): StatementSync {
    return this.owner.raw.prepare(this.sql);
  }

  async first<T = Record<string, unknown>>(column?: string): Promise<T | null> {
    const found = this.stmt().get(...this.args);
    if (!found) return null;
    const row = plain<Record<string, unknown>>(found);
    return (column ? (row[column] as T) : (row as T)) ?? null;
  }

  async all<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    return { success: true, results: this.stmt().all(...this.args).map((r) => plain<T>(r)), meta: { changes: 0, last_row_id: 0, duration: 0 } };
  }

  async run<T = Record<string, unknown>>(): Promise<D1Result<T>> {
    return this.execute<T>();
  }

  execute<T>(): D1Result<T> {
    const stmt = this.stmt();
    if (stmt.columns().length) {
      // RETURNING / SELECT inside run() or batch(): D1 reports the rows.
      const results = stmt.all(...this.args).map((r) => plain<T>(r));
      return { success: true, results, meta: { changes: results.length, last_row_id: 0, duration: 0 } };
    }
    const r = stmt.run(...this.args);
    return { success: true, results: [], meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid), duration: 0 } };
  }
}

export class SqliteD1 {
  constructor(readonly raw: DatabaseSync) {}

  prepare(sql: string) {
    return new SqliteStatement(this, sql);
  }

  // D1 batches are atomic: all statements commit or none do.
  async batch<T = Record<string, unknown>>(statements: SqliteStatement[]): Promise<D1Result<T>[]> {
    this.raw.exec("BEGIN IMMEDIATE");
    try {
      const out = statements.map((s) => s.execute<T>());
      this.raw.exec("COMMIT");
      return out;
    } catch (error) {
      this.raw.exec("ROLLBACK");
      throw error;
    }
  }

  async exec(sql: string) {
    this.raw.exec(sql);
  }
}

export function databasePath() {
  return path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.SENTINEL_DB_PATH || ".data/sentinel.sqlite");
}

export function openDatabase(file = databasePath()) {
  if (file !== ":memory:") mkdirSync(path.dirname(file), { recursive: true });
  const raw = new DatabaseSync(file);
  raw.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON;");
  const hasSchema = raw.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='sentinel_state'").get();
  if (!hasSchema) {
    const sqlFile = path.join(/*turbopackIgnore: true*/ process.cwd(), "sql", "fresh-install.sql");
    if (!existsSync(sqlFile)) throw new Error("Database initialiser sql/fresh-install.sql is missing");
    raw.exec("BEGIN IMMEDIATE");
    try {
      raw.exec(readFileSync(sqlFile, "utf8"));
      raw.exec("COMMIT");
    } catch (error) {
      raw.exec("ROLLBACK");
      throw error;
    }
  }
  return new SqliteD1(raw);
}

const globalStore = globalThis as typeof globalThis & { __sentinelDb?: SqliteD1 };

export async function getRawDb() {
  if (!globalStore.__sentinelDb) {
    try {
      globalStore.__sentinelDb = openDatabase();
    } catch (error) {
      console.error("[sentinel] storage unavailable", error);
      throw new Error("Live reference storage is unavailable");
    }
  }
  return globalStore.__sentinelDb;
}
