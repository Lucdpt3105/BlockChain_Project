const {execFileSync}=require('child_process');
// Reuse the running project's local PostgreSQL credentials in memory only.
const containers=JSON.parse(execFileSync('docker',['inspect','art_marketplace_postgres'],{encoding:'utf8'}));
const env=Object.fromEntries(containers[0].Config.Env.map(item=>{const i=item.indexOf('=');return [item.slice(0,i),item.slice(i+1)];}));
const db=new URL('postgresql://localhost:5432/'+encodeURIComponent(env.POSTGRES_DB));
db.username=env.POSTGRES_USER; db.password=env.POSTGRES_PASSWORD; db.searchParams.set('schema','public');
process.env.DATABASE_URL=db.toString();
