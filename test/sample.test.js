import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

process.env.DB_PATH = '/tmp/scout-sample-test.db';
const { default: app } = await import('../src/server.js');

const sample = JSON.parse(readFileSync(new URL('../src/sample-report.json', import.meta.url), 'utf8'));
let server, base;

describe('the bundled sample report works without the database', () => {
  before(async () => {
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(() => server.close());

  it('is a real page audit with the fields the report page renders', () => {
    assert.equal(sample.sample, true);
    assert.equal(sample.type, undefined);
    assert.ok(sample.host && sample.url && sample.title, 'host, url and title');
    assert.ok(Number.isFinite(sample.score) && sample.score >= 0 && sample.score <= 100, 'score is a number out of 100');
    assert.ok(Object.keys(sample.categories).length >= 5, 'category scores');
    assert.ok(Array.isArray(sample.findings) && sample.findings.length > 5, 'findings');
    for (const finding of sample.findings) {
      assert.ok(finding.title && finding.severity && finding.category, 'each finding has a title, severity and category');
      assert.ok(['critical', 'warning', 'info', 'pass'].includes(finding.severity), finding.severity);
    }
    assert.ok(sample.trust && ['safe', 'suspicious', 'high'].includes(sample.trust.verdict), 'trust verdict');
    assert.ok(Number.isFinite(sample.createdAt) && sample.createdAt > 0, 'a real timestamp');
  });

  it('serves the same report from the API without a saved row', async () => {
    const res = await fetch(`${base}/api/crawl/sample`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.host, sample.host);
    assert.equal(body.score, sample.score);
    assert.equal(body.sample, true);
  });

  it('serves the full report page with share tags', async () => {
    const res = await fetch(`${base}/sample`);
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.match(html, /<title>[^<]*Scout audit: /);
    assert.match(html, /og:title/);
    assert.ok(html.includes(sample.host));
  });

  it('keeps the home page sample preview pointing at a report that exists', async () => {
    const home = await (await fetch(`${base}/`)).text();
    assert.ok(home.includes('/api/crawl/sample'), 'home page fetches the bundled sample');
    assert.ok(!home.includes('/crawl/d155619f32'), 'no stale hard-coded report id');
    assert.ok(home.includes('href="/sample"'), 'the full-report link points at the sample page');
  });
});
