import pg from "pg";

// pg 는 date 컬럼을 Date 로 바꾸는데, 시간대 문제를 피하려 문자열 그대로 받는다.
pg.types.setTypeParser(1082, (v) => v);

type Queryable = pg.Pool | pg.PoolClient;

const globalForDb = globalThis as unknown as { __pool?: pg.Pool };

export function pool(): pg.Pool {
  if (!globalForDb.__pool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error("DATABASE_URL 이 설정되지 않았습니다.");
    globalForDb.__pool = new pg.Pool({
      connectionString,
      max: process.env.VERCEL ? 3 : 10,
      idleTimeoutMillis: 10_000,
    });
  }
  return globalForDb.__pool;
}

export async function q<T extends pg.QueryResultRow = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
  db: Queryable = pool(),
): Promise<T[]> {
  const r = await db.query<T>(text, params);
  return r.rows;
}

export async function q1<T extends pg.QueryResultRow = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
  db: Queryable = pool(),
): Promise<T | null> {
  const rows = await q<T>(text, params, db);
  return rows[0] ?? null;
}

export async function tx<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool().connect();
  try {
    await c.query("BEGIN");
    const out = await fn(c);
    await c.query("COMMIT");
    return out;
  } catch (e) {
    await c.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

export async function closePool() {
  await globalForDb.__pool?.end();
  globalForDb.__pool = undefined;
}
