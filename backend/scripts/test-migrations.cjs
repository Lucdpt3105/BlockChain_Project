// Validate the complete migration history in an isolated schema, never public.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { spawnSync } = require('node:child_process');
if (!process.env.DATABASE_URL) require('./local-config.cjs');
const schema = `migration_test_${randomUUID().replaceAll('-', '')}`;
const url = new URL(process.env.DATABASE_URL);
url.searchParams.set('schema', schema);
const env = { ...process.env, DATABASE_URL: url.toString() };
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient({ datasources: { db: { url: url.toString() } } });
async function main() {
  try {
    for (const args of [
      ['migrate', 'deploy'],
      ['migrate', 'diff', '--from-url', url.toString(), '--to-schema-datamodel', 'prisma/schema.prisma', '--exit-code'],
    ]) {
      const result = spawnSync(process.execPath, [require.resolve('prisma/build/index.js'), ...args], { env, encoding: 'utf8' });
      // Prisma success/error output contains migration names, not connection URLs.
      console.log(result.stdout.replaceAll(url.toString(), '[database]'));
      if (result.status !== 0) throw new Error(result.stderr.replaceAll(url.toString(), '[database]') || 'Migration drift detected');
    }
  } finally {
    assert.match(schema, /^migration_test_[a-f0-9]{32}$/);
    await prisma.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await prisma.$disconnect();
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
