const path = require('path');
const { spawnSync } = require('child_process');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
require('./local-config.cjs');
process.env.RPC_URL = 'http://127.0.0.1:8545';
process.env.CHAIN_ID = '31337';
process.env.PUBLIC_API_URL = `http://127.0.0.1:${process.env.LOCAL_API_PORT || '4002'}`;
process.env.STORAGE_MODE = 'local';
process.env.NODE_ENV = 'development';
const result = spawnSync(process.execPath, ['--import', 'tsx', 'prisma/seed.ts'], {
  cwd: path.resolve(__dirname, '..'), env: process.env, stdio: 'inherit',
});
process.exit(result.status ?? 1);
