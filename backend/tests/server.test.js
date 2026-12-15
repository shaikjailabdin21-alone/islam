import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const backendDir = path.resolve(here, '..');

process.env.CLIENT_URL = 'http://localhost:5173';
const { default: app } = await import('../src/app.js');

test('GET /health and GET /api/health return JSON 200 including behind reverse proxy headers', async (t) => {
  const server = app.listen(0, '0.0.0.0');
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  const { address, port } = server.address();
  assert.equal(address, '0.0.0.0');

  const rootRes = await fetch(`http://127.0.0.1:${port}/`);
  assert.equal(rootRes.status, 200);
  assert.deepEqual(await rootRes.json(), {
    success: true,
    message: 'QuranVerse API is running successfully!',
    status: 'OK',
  });

  for (const endpoint of ['/health', '/api/health']) {
    const res = await fetch(`http://127.0.0.1:${port}${endpoint}`, {
      headers: { 'X-Forwarded-For': '203.0.113.10' },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.ok(['ok', 'degraded'].includes(body.data.status));
    assert.ok(['connected', 'disconnected'].includes(body.data.database));
  }
});

test('src/server.js binds to 0.0.0.0 on process.env.PORT and answers /health', async (t) => {
  const testPort = 5098;
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: backendDir,
    env: {
      ...process.env,
      PORT: String(testPort),
      HOST: '127.0.0.1',
      MONGODB_URI: 'mongodb://127.0.0.1:27999/unavailable',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  t.after(async () => {
    if (child.exitCode !== null || child.signalCode !== null) return;
    child.kill('SIGTERM');
    await new Promise((resolve) => {
      const killer = setTimeout(() => {
        if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
        resolve();
      }, 3000);
      child.once('exit', () => {
        clearTimeout(killer);
        resolve();
      });
    });
  });

  let stdout = '';
  let stderr = '';
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Server start timeout. stdout=${stdout} stderr=${stderr}`)),
      20000,
    );
    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
      if (stdout.includes(`listening on http://0.0.0.0:${testPort}`)) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Server exited prematurely with code ${code}. stdout=${stdout} stderr=${stderr}`));
    });
  });

  const rootRes = await fetch(`http://127.0.0.1:${testPort}/`);
  assert.equal(rootRes.status, 200);
  assert.deepEqual(await rootRes.json(), {
    success: true,
    message: 'QuranVerse API is running successfully!',
    status: 'OK',
  });

  const healthRes = await fetch(`http://127.0.0.1:${testPort}/health`);
  assert.equal(healthRes.status, 200);
  const healthBody = await healthRes.json();
  assert.equal(healthBody.success, true);

  const apiHealthRes = await fetch(`http://127.0.0.1:${testPort}/api/health`);
  assert.equal(apiHealthRes.status, 200);

  const langsRes = await fetch(`http://127.0.0.1:${testPort}/api/languages`);
  assert.equal(langsRes.status, 200);
  const langsBody = await langsRes.json();
  assert.equal(langsBody.data.length, 7);
});
