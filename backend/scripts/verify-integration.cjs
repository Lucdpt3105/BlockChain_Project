process.env.TEST_API_URL = 'http://127.0.0.1:4004';
process.env.TEST_CLIENT_URL = 'http://127.0.0.1:3002';
require('./integration.cjs');
