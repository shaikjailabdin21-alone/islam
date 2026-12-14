import 'dotenv/config';
import app from './app.js';
import { connectDatabase } from './config/db.js';

const port = Number(process.env.PORT || 5000);
const host = process.env.HOST || '127.0.0.1';
const server = app.listen(port, host, () => console.log(`QuranVerse API listening on http://${host}:${port}`));
server.on('error', (error) => {
  console.error(`API server failed to listen on ${host}:${port}: ${error.message}`);
  process.exitCode = 1;
});

connectDatabase().then(() => {
  console.log('MongoDB connected sucessfully port 5000.');
}).catch((error) => {
  // Keep health and language endpoints available so the API can report a useful
  // degraded status while MongoDB is being installed or started.
  console.error(`MongoDB connection failed: ${error.message}`);
  console.error('Start MongoDB locally or set MONGODB_URI in backend/.env.');
});

function shutdown() {
  server.close(() => process.exit(0));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
