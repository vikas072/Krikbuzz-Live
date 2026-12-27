import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const TRANSIENT_PG_CODES = new Set([
  '57P01', // admin_shutdown: terminating connection due to administrator command
  '57P02', // crash_shutdown
  '57P03', // cannot_connect_now
  '08006', // connection_failure
  '08001', // sqlclient_unable_to_establish_sqlconnection
  '08003', // connection_does_not_exist
  'ECONNRESET',
  'ETIMEDOUT',
  'EPIPE',
]);

export function isTransientPgError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: unknown; message?: unknown; cause?: unknown };
  if (typeof record.code === 'string' && TRANSIENT_PG_CODES.has(record.code)) {
    return true;
  }
  if (typeof record.message === 'string') {
    const msg = record.message.toLowerCase();
    if (
      msg.includes('terminating connection due to administrator command') ||
      msg.includes('connection terminated unexpectedly') ||
      msg.includes('server closed the connection unexpectedly') ||
      msg.includes('socket hang up')
    ) {
      return true;
    }
  }
  if (record.cause && record.cause !== err) {
    return isTransientPgError(record.cause);
  }
  return false;
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      max: 10,
      connectionTimeoutMillis: 15_000,
      idleTimeoutMillis: 30_000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10_000,
      allowExitOnIdle: true,
    });

    global._postgresPool.on('error', (err) => {
      if (isTransientPgError(err)) {
        // Cloud SQL Developer / proxy recycled an idle socket; pg.Pool automatically discards it
        // and reconnects cleanly on the next query.
        console.warn(`Idle SQL pool connection recycled (${err.message}); pool will reconnect on demand.`);
        return;
      }
      console.error('Unexpected SQL pool error:', err instanceof Error ? err.message : String(err));
    });
  }
  return global._postgresPool;
};

export async function closePool(): Promise<void> {
  if (!global._postgresPool) return;
  const current = global._postgresPool;
  global._postgresPool = undefined;
  try {
    await current.end();
  } catch {
    // Ignore errors while closing during shutdown
  }
}

const pool = createPool();
export const db = drizzle(pool, { schema });
