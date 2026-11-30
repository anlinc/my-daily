import { createServer } from 'vite';

try {
  const server = await createServer({ logLevel: 'warn', server: { port: Number(process.env.PORT || 3000) } });
  await server.listen();
  const address = server.httpServer.address();
  console.log(`MY DAILY is ready at http://localhost:${address.port}`);
} catch (error) {
  console.error(`Could not start MY DAILY: ${error.message}`);
  process.exitCode = 1;
}
