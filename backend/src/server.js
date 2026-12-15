import 'dotenv/config';
import app from './app.js';
import { connectDatabase } from './config/db.js';
import { ensureLanguagesSeeded } from './models/Language.js';

const PORT = process.env.PORT || 5000;
const HOST = '0.0.0.0';

const server = app.listen(PORT, HOST, () => {
  console.log(`QuranVerse API listening on http://${HOST}:${PORT}`);
});

server.on('error', (error) => {
  console.error(`API server failed to listen on ${HOST}:${PORT}: ${error.message}`);
  process.exitCode = 1;
});

connectDatabase().then(async () => {
  console.log(`MongoDB connected successfully (API port ${PORT}).`);
  await ensureLanguagesSeeded().catch((err) => {
    console.warn(`Language seed skipped: ${err.message}`);
  });
}).catch((error) => {
  // Keep health and language endpoints available so the API can report a useful
  // degraded status while MongoDB is being installed or started.
  console.error(`MongoDB connection failed: ${error.message}`);
  console.error('Start MongoDB locally or set MONGODB_URI in backend/.env.');
});

function shutdown() {
  server.closeIdleConnections?.();
  server.close(() => process.exit(0));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
