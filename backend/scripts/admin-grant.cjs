// Explicit operator command. Never create a default administrator or password.
const args = process.argv.slice(2);
if (args.includes('--local')) require('./local-config.cjs');
else require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
  const flags = ['--id', '--email', '--wallet'].filter(flag => args.includes(flag));
  if (flags.length !== 1) throw new Error('Usage: npm run admin:grant -- [--local] --email <email> | --wallet <address> | --id <user-id>');
  const flag = flags[0], value = args[args.indexOf(flag) + 1];
  if (!value || value.startsWith('--')) throw new Error('Missing account identifier.');
  const where = flag === '--id' ? { id: value } : flag === '--email' ? { email: value.toLowerCase() } : { walletAddress: value.toLowerCase() };
  const user = await prisma.user.findUnique({ where });
  if (!user) throw new Error('Account not found. Register first.');
  if (user.accountStatus !== 'ACTIVE') throw new Error('Account is disabled. Restore it through an existing administrator.');
  if (user.role === 'ADMIN') { console.log('Account already has ADMIN access.'); return; }
  await prisma.$transaction([
    prisma.user.update({ where: { id: user.id }, data: { role: 'ADMIN', authVersion: { increment: 1 } } }),
    prisma.refreshToken.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: new Date() } }),
  ]);
  console.log('ADMIN access granted to the selected account. Sign in again and open /admin.');
}
main().catch(error => { console.error(error.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
