import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';

// The storage driver is chosen when src/db.js is first imported, so set it first.
process.env.DB_PATH = path.join(os.tmpdir(), `scout-server-test-${process.pid}.db`);
const { default: app } = await import('../src/server.js');

async function withServer(run) {
  const server = app.listen(0);
  await new Promise((ok) => server.once('listening', ok));
  const base = `http://127.0.0.1:${server.address().port}`;
  try { await run(base); } finally { await new Promise((ok) => server.close(ok)); }
}

const post = (base, route, body) => fetch(base + route, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});

test('a URL the crawler cannot use is rejected before it costs a rate-limit slot', async () => {
  await withServer(async (base) => {
    // Whole-site crawls allow two per visitor per ten minutes.
    for (const url of ['not a url', 'http://[::ffff:127.0.0.1]/', 'http://10.0.0.7/']) {
      const r = await post(base, '/api/site-crawl', { url });
      assert.equal(r.status, 400, url);
      assert.ok((await r.json()).error, url);
    }
    // Three rejected submissions, and the allowance is still untouched.
    const stillAllowed = await post(base, '/api/site-crawl', { url: 'http://[::1]/' });
    assert.equal(stillAllowed.status, 400);
  });
});

test('a single-page audit rejects a bad URL without spending one of the six', async () => {
  await withServer(async (base) => {
    for (let i = 0; i < 7; i++) {
      const r = await post(base, '/api/crawl', { url: 'http://[::ffff:127.0.0.1]/' });
      assert.equal(r.status, 400, `request ${i + 1}`);
    }
  });
});

test('an empty URL is rejected on both routes', async () => {
  await withServer(async (base) => {
    assert.equal((await post(base, '/api/crawl', {})).status, 400);
    assert.equal((await post(base, '/api/site-crawl', {})).status, 400);
  });
});
