import dotenv from 'dotenv';
dotenv.config();

// Sentry must be imported and initialized before any other instrumented modules.
// No-ops when SENTRY_DSN is unset — safe to deploy without a DSN.
import * as Sentry from '@sentry/node';
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV || 'development',
    release: process.env.APP_VERSION || process.env.npm_package_version,
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE || 0.1),
  });
}

import type { Server } from 'http';
import { assertCriticalEnv } from './utils/env';
assertCriticalEnv();

import { initDatabase, pool } from './pg-db';
import { createApp } from './app';
import { logger } from './utils/logger';
import { reconnectAllSavedSessions } from './services/whatsappWebSession';
import { runScheduledBackups } from './routes/audit';

const app = createApp();
const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || (process.env.DEPLOYMENT_MODE === 'onprem' ? '127.0.0.1' : undefined);

let server: Server | undefined;
let shuttingDown = false;

function shutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('Shutting down', { signal });

  const forceTimer = setTimeout(() => {
    logger.error('Graceful shutdown timed out — forcing exit');
    process.exit(1);
  }, 25_000);
  forceTimer.unref?.();

  const finish = async () => {
    try {
      await pool.end();
    } catch {
      /* pool may already be closed */
    }
    try {
      await logger.flush();
    } catch {
      /* ignore flush errors on exit */
    }
    clearTimeout(forceTimer);
    process.exit(0);
  };

  if (!server) {
    void finish();
    return;
  }
  server.close(err => {
    if (err) {
      logger.error('HTTP server close error', { error: err.message });
    }
    void finish();
  });
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', reason => {
  logger.fatal('Unhandled promise rejection', {
    error: reason instanceof Error ? reason.message : String(reason),
    stack: reason instanceof Error ? reason.stack : undefined,
  });
});
process.on('uncaughtException', err => {
  logger.fatal('Uncaught exception', {
    error: err.message,
    stack: err.stack,
  });
  Promise.resolve(logger.flush())
    .catch(() => undefined)
    .finally(() => process.exit(1));
});

initDatabase()
  .then(() => {
    const onListening = () => {
      const env = process.env.NODE_ENV || 'development';
      logger.info('API server started', {
        port: Number(PORT),
        environment: env,
        db: 'postgresql',
      });
    };
    server = HOST ? app.listen(PORT, HOST, onListening) : app.listen(PORT, onListening);
    // Reconnect WhatsApp Web sessions in background (non-blocking)
    reconnectAllSavedSessions(pool).catch(() => {});
    // Scheduled backup check — runs every 6 hours
    runScheduledBackups().catch(() => {});
    setInterval(() => runScheduledBackups().catch(() => {}), 6 * 60 * 60 * 1000);
  })
  .catch(err => {
    logger.fatal('Failed to start server', {
      error: err instanceof Error ? err.message : String(err),
      stack: err instanceof Error ? err.stack : undefined,
    });
    process.exit(1);
  });
