require('./local-config.cjs');
const {PrismaClient}=require('@prisma/client');
const db=new PrismaClient();
(async()=>{try { console.log('Local database counts:',{users:await db.user.count(),artworks:await db.artwork.count(),transactions:await db.transaction.count()}); } finally {await db.$disconnect();}})().catch(e=>{console.error(e.code||e.message);process.exitCode=1;});
