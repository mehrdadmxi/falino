import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

export interface D1RunResult {
  success: boolean;
  meta: {
    changes: number;
    last_row_id: number | bigint;
  };
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<D1RunResult>;
}

/**
 * Cloudflare D1-compatible database interface.
 * Works identically with native Cloudflare Workers D1 bindings (env.DB),
 * the Cloudflare D1 REST API, and the local D1-compatible fallback used
 * when Cloudflare D1 credentials are not configured in preview.
 */
export interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatement;
  exec(query: string): Promise<void>;
}

export type DatabaseMode = 'cloudflare-d1-binding' | 'cloudflare-d1-rest' | 'local-preview';

interface CloudflareD1RestConfig {
  accountId: string;
  databaseId: string;
  apiToken: string;
}

const SAFE_CLOUDFLARE_ID = /^[a-zA-Z0-9-]{8,64}$/;

interface CloudflareD1QueryResponse<T> {
  success: boolean;
  errors?: Array<{ code?: number; message?: string }>;
  result?: Array<{
    success: boolean;
    results?: T[];
    meta?: {
      changes?: number;
      last_row_id?: number;
    };
  }>;
}

function readCloudflareD1RestConfig(): CloudflareD1RestConfig | null {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim() || '';
  const databaseId = process.env.CLOUDFLARE_D1_DATABASE_ID?.trim() || '';
  const apiToken = process.env.CLOUDFLARE_API_TOKEN?.trim() || '';

  if (!accountId || !databaseId || !apiToken) {
    return null;
  }

  if (!SAFE_CLOUDFLARE_ID.test(accountId) || !SAFE_CLOUDFLARE_ID.test(databaseId)) {
    throw new Error('Invalid CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_D1_DATABASE_ID format.');
  }

  return { accountId, databaseId, apiToken };
}

export function createCloudflareD1RestAdapter(
  config: CloudflareD1RestConfig,
  fetchImpl: typeof fetch = fetch,
): D1DatabaseLike {
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${config.accountId}/d1/database/${config.databaseId}/query`;

  async function executeQuery<T>(sql: string, params: unknown[] = []) {
    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ sql, params }),
    });

    const json = (await response.json().catch(() => ({}))) as CloudflareD1QueryResponse<T>;
    if (!response.ok || !json.success) {
      const detail = json.errors?.[0]?.message || `HTTP ${response.status}`;
      throw new Error(`Cloudflare D1 query failed: ${detail}`);
    }

    const statementResult = json.result?.[0];
    if (!statementResult || !statementResult.success) {
      throw new Error('Cloudflare D1 statement did not succeed.');
    }

    return statementResult;
  }

  return {
    prepare(query: string): D1PreparedStatement {
      let boundValues: unknown[] = [];
      const wrapped: D1PreparedStatement = {
        bind(...values: unknown[]) {
          boundValues = values;
          return wrapped;
        },
        async first<T = Record<string, unknown>>() {
          const result = await executeQuery<T>(query, boundValues);
          const firstRow = result.results?.[0];
          return firstRow ?? null;
        },
        async all<T = Record<string, unknown>>() {
          const result = await executeQuery<T>(query, boundValues);
          return { results: result.results ?? [] };
        },
        async run() {
          const result = await executeQuery(query, boundValues);
          return {
            success: true,
            meta: {
              changes: result.meta?.changes ?? 0,
              last_row_id: result.meta?.last_row_id ?? 0,
            },
          };
        },
      };
      return wrapped;
    },
    async exec(query: string) {
      await executeQuery(query, []);
    },
  };
}

function createLocalPreviewD1Adapter(sqlite: Database.Database): D1DatabaseLike {
  return {
    prepare(query: string): D1PreparedStatement {
      const stmt = sqlite.prepare(query);
      let boundValues: unknown[] = [];
      const wrapped: D1PreparedStatement = {
        bind(...values: unknown[]) {
          boundValues = values;
          return wrapped;
        },
        async first<T = Record<string, unknown>>() {
          const row = stmt.get(...boundValues) as T | undefined;
          return row ?? null;
        },
        async all<T = Record<string, unknown>>() {
          const rows = stmt.all(...boundValues) as T[];
          return { results: rows };
        },
        async run() {
          const info = stmt.run(...boundValues);
          return {
            success: true,
            meta: {
              changes: info.changes,
              last_row_id: info.lastInsertRowid,
            },
          };
        },
      };
      return wrapped;
    },
    async exec(query: string) {
      sqlite.exec(query);
    },
  };
}

const DEFAULT_PREVIEW_STORE_PATH = path.resolve(process.cwd(), 'data', 'faalino.sqlite');

export function createDatabase(filePath: string): {
  db: D1DatabaseLike;
  close: () => void;
} {
  if (filePath !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(filePath)), { recursive: true });
  }
  const sqlite = new Database(filePath);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('foreign_keys = ON');
  sqlite.pragma('busy_timeout = 5000');

  const migrationsDir = path.resolve(process.cwd(), 'migrations');
  const migrationFiles = fs
    .readdirSync(migrationsDir)
    .filter((name) => name.endsWith('.sql'))
    .sort();
  for (const file of migrationFiles) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    sqlite.exec(sql);
  }

  return {
    db: createLocalPreviewD1Adapter(sqlite),
    close: () => sqlite.close(),
  };
}

let cachedDb: D1DatabaseLike | null = null;
let cachedMode: DatabaseMode | null = null;

/**
 * Allows Cloudflare Workers runtimes to inject a native env.DB binding directly.
 */
export function setDatabaseBinding(d1: D1DatabaseLike): void {
  cachedDb = d1;
  cachedMode = 'cloudflare-d1-binding';
}

export function getDatabaseMode(): DatabaseMode {
  if (cachedMode) return cachedMode;
  return readCloudflareD1RestConfig() ? 'cloudflare-d1-rest' : 'local-preview';
}

export function getDatabase(): D1DatabaseLike {
  if (!cachedDb) {
    const d1Config = readCloudflareD1RestConfig();
    if (d1Config) {
      cachedDb = createCloudflareD1RestAdapter(d1Config);
      cachedMode = 'cloudflare-d1-rest';
    } else {
      const created = createDatabase(DEFAULT_PREVIEW_STORE_PATH);
      cachedDb = created.db;
      cachedMode = 'local-preview';
    }
  }
  return cachedDb;
}
