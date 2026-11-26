import { createApp } from './app';
import { env } from './lib/env';
import { startJobs } from './jobs/cron';
import { prisma } from './lib/prisma';

const app = createApp();

const server = app.listen(env.port, () => {
  console.log(`\n  EMS API listening on http://localhost:${env.port}`);
  console.log(`  Health: http://localhost:${env.port}/health\n`);
  if (!env.isTest) startJobs();
});

async function shutdown(signal: string) {
  console.log(`\n[server] ${signal} received, shutting down`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));
