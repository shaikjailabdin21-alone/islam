import test from 'node:test';
import assert from 'node:assert/strict';

process.env.CLIENT_URL = 'http://localhost:5173';
const { default: app } = await import('../src/app.js');

test('CORS permits the configured origin and credentials', async (t) => {
  const server = app.listen(0);
  t.after(() => { server.closeAllConnections(); server.close(); });
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const { port } = server.address();
  const response = await fetch(`http://127.0.0.1:${port}/api/health`, { headers: { Origin: 'http://localhost:5173' } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
});

test('CORS rejects an unconfigured origin with JSON 403', async (t) => {
  const server = app.listen(0);
  t.after(() => { server.closeAllConnections(); server.close(); });
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const { port } = server.address();
  const response = await fetch(`http://127.0.0.1:${port}/api/health`, { headers: { Origin: 'https://bad.example' } });
  assert.equal(response.status, 403);
  assert.equal(response.headers.get('content-type').includes('application/json'), true);
});

test('CORS answers preflight with credentials and allowed headers', async (t) => {
  const server = app.listen(0);
  t.after(() => { server.closeAllConnections(); server.close(); });
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const { port } = server.address();
  const response = await fetch(`http://127.0.0.1:${port}/api/bookmarks`, {
    method: 'OPTIONS', headers: { Origin: 'http://localhost:5173', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' },
  });
  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
  assert.match(response.headers.get('access-control-allow-headers'), /Content-Type/i);
});

test('unknown API routes return consistent JSON 404', async (t) => {
  const server = app.listen(0);
  t.after(() => { server.closeAllConnections(); server.close(); });
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const { port } = server.address();
  const response = await fetch(`http://127.0.0.1:${port}/api/missing`);
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error.code, 'NOT_FOUND');
});

test('CORS permits Netlify production and deploy-preview origins with credentials', async (t) => {
  const server = app.listen(0);
  t.after(() => { server.closeAllConnections(); server.close(); });
  await new Promise((resolve, reject) => { server.once('listening', resolve); server.once('error', reject); });
  const { port } = server.address();
  for (const origin of ['https://quranverse-30.netlify.app', 'https://deploy-preview-42--quranverse-30.netlify.app']) {
    const preflight = await fetch(`http://127.0.0.1:${port}/api/surahs`, {
      method: 'OPTIONS',
      headers: { Origin: origin, 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'content-type' },
    });
    assert.equal(preflight.status, 204);
    assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
    assert.equal(preflight.headers.get('access-control-allow-credentials'), 'true');

    const response = await fetch(`http://127.0.0.1:${port}/api/surahs`, { headers: { Origin: origin } });
    assert.equal(response.headers.get('access-control-allow-origin'), origin);
    assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
  }
});
