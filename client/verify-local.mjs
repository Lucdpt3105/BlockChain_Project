// Isolated UI verification against the local verification API.
process.env.LOCAL_API_PORT = '4004';
const { createServer } = await import('vite');
const server = await createServer({ server: { host: '127.0.0.1', port: 3002, strictPort: true } });
await server.listen();
server.printUrls();
