/**
 * Host-scoped dispatcher activation: exactly ONE scanner per server/container.
 *
 * Instances compete for a PostgreSQL session-level advisory lock keyed by the
 * machine hostname (in Kubernetes the pod hostname is per-container, giving a
 * per-container scanner). Semantics:
 *
 * - `pg_try_advisory_lock` is session-level: the lock lives on a *dedicated*
 *   pg client (NOT the Sequelize pool — pooled connections get recycled).
 * - If the lock-holding process crashes, its DB connection drops and the lock
 *   is released by PostgreSQL itself — another instance on the same host
 *   acquires it within RETRY_LOCK_MS. No heartbeat protocol, no split brain.
 * - Instances that don't hold the lock run nothing and stay cheap (one lock
 *   attempt per retry interval).
 */
import crypto from 'crypto';
import os from 'os';
import pg from 'pg';
import {
  POSTGRES_DATABASE,
  POSTGRES_HOST,
  POSTGRES_PASSWORD,
  POSTGRES_PORT,
  POSTGRES_URL,
  POSTGRES_USER,
} from '../constants/db';
import {
  startNotificationScanner,
  stopNotificationScanner,
} from './notification-dispatcher';

const RETRY_LOCK_MS = 10_000;

/** Stable positive 52-bit int from a role string (safe for advisory bigint). */
function advisoryLockKey(role: string): string {
  const md5 = crypto.createHash('md5').update(role).digest('hex');
  return BigInt('0x' + md5.slice(0, 13)).toString();
}

function buildClientConfig(): pg.ClientConfig {
  const config: pg.ClientConfig = POSTGRES_URL
    ? { connectionString: POSTGRES_URL }
    : {
        host: POSTGRES_HOST,
        port: POSTGRES_PORT,
        user: POSTGRES_USER,
        password: POSTGRES_PASSWORD,
        database: POSTGRES_DATABASE,
      };
  if (process.env.POSTGRES_SSL === 'true' || process.env.VERCEL_ENV === 'production') {
    config.ssl = { rejectUnauthorized: false };
  }
  return config;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Start the host-scoped dispatcher. Idempotent; never throws (async loop).
 * Override hostname with DISPATCHER_ROLE_HOSTNAME (useful for tests or when
 * multiple processes intentionally share one host key).
 */
export function startNotificationDispatcher(): void {
  const hostname = process.env.DISPATCHER_ROLE_HOSTNAME || os.hostname();
  const lockKey = advisoryLockKey(`notification-dispatcher:${hostname}`);
  const clientConfig = buildClientConfig();
  let stopping = false;
  // Current role client, so shutdown can drop the connection — which both
  // releases the advisory lock server-side and unblocks the main loop.
  let activeClient: pg.Client | null = null;

  void (async () => {
    while (!stopping) {
      const client = new pg.Client(clientConfig);
      // Resolves when the connection dies (lock released server-side).
      let connectionLost: () => void = () => {};
      const disconnected = new Promise<void>((resolve) => {
        connectionLost = resolve;
      });
      client.on('error', () => connectionLost());
      client.on('end', () => connectionLost());

      try {
        await client.connect();
        activeClient = client;
        const res = await client.query('SELECT pg_try_advisory_lock($1) AS ok', [lockKey]);
        if (res.rows[0]?.ok) {
          console.log(
            `[notification-dispatcher] lock acquired for host "${hostname}" — scanner ON`,
          );
          startNotificationScanner();
          await disconnected;
          stopNotificationScanner();
          console.log(
            `[notification-dispatcher] lock lost for host "${hostname}" — scanner OFF, will retry`,
          );
        } else {
          // Another instance on this host is the scanner. Idle cheaply.
          await client.end();
          if (!stopping) await sleep(RETRY_LOCK_MS);
          continue;
        }
      } catch (err: any) {
        console.error(
          '[notification-dispatcher] role acquisition error:',
          err?.message || err,
        );
        if (!stopping) await sleep(RETRY_LOCK_MS);
      } finally {
        activeClient = null;
        try {
          await client.end();
        } catch {
          // already closed
        }
      }
    }
    console.log('[notification-dispatcher] role loop exited');
  })();

  const shutdown = () => {
    if (stopping) return;
    stopping = true;
    stopNotificationScanner();
    // Drop the role connection: releases the advisory lock immediately and
    // resolves `disconnected` so the process can exit cleanly on restart.
    if (activeClient) {
      activeClient.end().catch(() => {});
      activeClient = null;
    }
  };
  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}
