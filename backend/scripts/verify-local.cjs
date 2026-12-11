// Separate verification port: leaves any existing local API process untouched.
process.env.LOCAL_API_PORT = '4004';
process.env.LOCAL_CLIENT_URL = 'http://127.0.0.1:3002';
require('./local-server.cjs');
