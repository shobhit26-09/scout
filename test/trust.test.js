import test from 'node:test';
import assert from 'node:assert/strict';
import * as cheerio from 'cheerio';
import { trustFindings } from '../src/trust.js';

const snippet = (q, el) => q.html(el);
const whereIs = () => 'page';
const clean = '<html><head><title>Sunrise Dental Clinic</title></head><body><h1>Sunrise Dental</h1><a href="/contact">Contact</a><a href="/privacy">Privacy</a><p>Book an appointment.</p></body></html>';
const login = '<html><head><title>PayPal sign in</title></head><body><h1>PayPal</h1><form action="http://paypal.example/login"><input type="password" name="pw"></form><a href="/contact">Contact</a><a href="/privacy">Privacy</a></body></html>';

const run = (html, { host = 'sunrisedental.example', url = 'https://sunrisedental.example/', https = true, signals }) => {
  const $ = cheerio.load(html);
  return trustFindings({ host, url, https, chain: [], $, text: $('body').text(), signals, snippet, whereIs });
};
const age = (days) => ({ ok: true, created: Date.now() - days * 86_400_000, registrar: 'Namecheap' });
const noSb = { status: 'unavailable', reason: 'no API key configured' };

test('a young domain on its own is suspicious, not high risk', () => {
  const r = run(clean, { signals: { age: age(20), sb: noSb } });
  assert.equal(r.trust.verdict, 'suspicious');
  assert.ok(r.findings.some((f) => f.id === 'trust-age' && f.severity === 'critical'));
});

test('an established domain with nothing else wrong is safe', () => {
  const r = run(clean, { signals: { age: age(2000), sb: noSb } });
  assert.equal(r.trust.verdict, 'safe');
});

test('a young domain plus a second independent signal reaches high risk', () => {
  const r = run(clean, { host: 'sunrisedental.xyz', url: 'https://sunrisedental.xyz/', signals: { age: age(20), sb: noSb } });
  assert.equal(r.trust.verdict, 'high');
});

test('a Safe Browsing threat is high risk on its own', () => {
  const r = run(clean, { signals: { age: age(2000), sb: { status: 'threat', threats: ['MALWARE'] } } });
  assert.equal(r.trust.verdict, 'high');
});

test('a password form on an http page is high risk on its own', () => {
  const r = run(login, { host: 'paypal.example', url: 'http://paypal.example/', https: false, signals: { age: age(2000), sb: noSb } });
  assert.equal(r.trust.verdict, 'high');
});

test('a trivial single signal does not reach suspicious', () => {
  const html = '<html><head><title>Sunrise Dental Clinic</title></head><body><h1>Sunrise Dental</h1><a href="/contact">Contact</a><a href="/privacy">Privacy</a><a href="mailto:hi@gmail.com">Email</a><p>Book an appointment.</p></body></html>';
  const r = run(html, { signals: { age: age(2000), sb: noSb } });
  assert.equal(r.trust.verdict, 'safe');
});
