// ============================================================================
// TaskMaster-Uni — Директна връзка към PostgreSQL чрез node-postgres (pg)
// БЕЗ ORM (няма Prisma, Drizzle, Sequelize или Supabase клиент).
// Всички заявки се изпълняват като явни параметризирани SQL команди.
// ============================================================================

import { Pool, QueryResult, QueryResultRow } from "pg";
import { formatPgError } from "./pg-errors";

declare global {
  // eslint-disable-next-line no-var
  var __taskmasterPgPool: Pool | undefined;
}

function createPool(): Pool {
  const connectionString = (
    process.env.DATABASE_URL ||
    "postgresql://postgres:postgres@localhost:5432/taskmaster_uni"
  ).trim();

  const useSsl =
    process.env.DATABASE_SSL?.trim() === "true" ||
    connectionString.includes("supabase.");

  const pool = new Pool({
    connectionString,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
    max: 5,
    idleTimeoutMillis: 15000,
    connectionTimeoutMillis: 15000,
    keepAlive: true,
    keepAliveInitialDelayMillis: 10000,
  });

  pool.on("error", () => {
    // Предотвратява необработена грешка при затворена idle връзка след sleep/мрежово прекъсване
  });

  return pool;
}

export function getPool(): Pool {
  if (!global.__taskmasterPgPool) {
    global.__taskmasterPgPool = createPool();
  }
  return global.__taskmasterPgPool;
}

async function resetPool(): Promise<void> {
  const existing = global.__taskmasterPgPool;
  global.__taskmasterPgPool = undefined;
  if (existing) {
    await existing.end().catch(() => undefined);
  }
}

/**
 * Изпълнява параметризирана SQL заявка ($1, $2, ...) директно върху PostgreSQL.
 */
export async function sqlQuery<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params: unknown[] = []
): Promise<QueryResult<T>> {
  const pool = getPool();
  try {
    return await pool.query<T>(text, params);
  } catch (err: unknown) {
    throw new Error(formatPgError(err));
  }
}

/**
 * Проверка на връзката към PostgreSQL с явни колони (без SELECT *).
 */
export async function checkDatabaseHealth(): Promise<{
  connected: boolean;
  dbName?: string;
  pgVersion?: string;
  error?: string;
}> {
  try {
    const res = await sqlQuery<{ db_name: string; pg_version: string }>(
      `SELECT current_database() AS db_name, version() AS pg_version`
    );
    const row = res.rows[0];
    return {
      connected: true,
      dbName: row?.db_name,
      pgVersion: row?.pg_version?.split(" ").slice(0, 2).join(" "),
    };
  } catch {
    // При заспали/прекъснати сокети рестартираме пула и опитваме веднъж на чисто
    await resetPool();
    try {
      const retryRes = await sqlQuery<{ db_name: string; pg_version: string }>(
        `SELECT current_database() AS db_name, version() AS pg_version`
      );
      const row = retryRes.rows[0];
      return {
        connected: true,
        dbName: row?.db_name,
        pgVersion: row?.pg_version?.split(" ").slice(0, 2).join(" "),
      };
    } catch (retryErr: unknown) {
      const message =
        retryErr instanceof Error ? retryErr.message : "Грешка при връзка с PostgreSQL";
      return {
        connected: false,
        error: message,
      };
    }
  }
}
