import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { crawl, rewritePage } from '../crawler.js';

const A = '159b132-d595-4643-9435-14a10fa29338';
const B = 'ab9b1320-d595-4643-9435-14a10fa29338';
const C = '15ffffff-d595-4643-9435-14a10fa29338';
const GONE = 'dead0000-d595-4643-9435-14a10fa29338';

/** Serves `pages(origin)` (path → html/Buffer), runs fn, then cleans up. */
async function withSite(pages, fn) {
  const hits = {};
  const server = http.createServer((req, res) => {
    hits[req.url] = (hits[req.url] ?? 0) + 1;
    const page = pages(`http://${req.headers.host}`)[req.url];
    res.writeHead(page === undefined ? 404 : 200, { 'content-type': 'text/html' });
    res.end(page);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const out = await fs.mkdtemp(path.join(os.tmpdir(), 'crawler-'));
  try {
    await fn(`http://127.0.0.1:${server.address().port}`, out, hits);
  } finally {
    server.closeAllConnections();
    server.close();
    await fs.rm(out, { recursive: true });
  }
}
const quiet = { log() {} };

test('crawls recursively, handles cycles, rewrites only matching links', async () => {
  const other = `<a href="/about">x</a><a href='https://e.com/documents/${A}'>y</a><a href="/documents/${A}/view">z</a><img src="/i.png">`;
  await withSite((o) => ({
    '/': `<a href="${o}/documents/${A}#s1">A</a>${other}`,
    [`/documents/${A}`]: `<a href=/documents/${B}>B</a><a href="/documents/${GONE}">G</a>`,
    [`/documents/${B}`]: `<a href="${A}">A</a><a href="/documents/${C}/">C</a>`,
    [`/documents/${C}/`]: `<a href="/documents/${A}">A</a>`,
  }), async (origin, out, hits) => {
    const r = await crawl(origin, { ...quiet, out });
    const read = (f) => fs.readFile(path.join(out, f), 'utf8');
    assert.equal(r.saved, 4);
    assert.deepEqual(r.failed.map((f) => f.error), ['HTTP 404']);
    assert.equal(await read('index.html'), `<a href="15/${A}.html#s1">A</a>${other}`);
    assert.equal(await read(`15/${A}.html`),
      `<a href="../ab/${B}.html">B</a><a href="../de/${GONE}.html">G</a>`);
    assert.equal(await read(`ab/${B}.html`),
      `<a href="../15/${A}.html">A</a><a href="../15/${C}.html">C</a>`);
    assert.equal(await read(`15/${C}.html`), `<a href="${A}.html">A</a>`);
    assert.ok(Object.values(hits).every((n) => n === 1));
  });
});

test('initial URL can be a document; --max limits documents', async () => {
  await withSite(() => ({
    [`/app/documents/${A}`]: `<a href="/app/documents/${B}">B</a><a href="/app/documents/${C}">C</a><a href="/documents/${B}">no</a>`,
    [`/app/documents/${B}`]: 'b',
  }), async (origin, out) => {
    const r = await crawl(`${origin}/app/documents/${A}`, { ...quiet, out, max: 2 });
    assert.deepEqual([r.saved, r.skipped, r.otherDocs.length], [2, 1, 1]);
    assert.match(await fs.readFile(path.join(out, 'index.html'), 'utf8'), new RegExp(`url=15/${A}\\.html`));
  });
});

test('preserves bytes, ignores links in comments/scripts, records header charset', () => {
  const src = Buffer.from(`<html><head></head><!-- <a href="/documents/${A}"> --><script>'<a href="/documents/${A}">'</script>Bogot\xe1 &nbsp;`, 'latin1');
  const run = (cs) => rewritePage(src, 'http://s/', 'index.html', new Set(['s']), cs);
  assert.ok(run().body.equals(src));
  assert.equal(run().docs.size, 0);
  assert.equal(run('windows-1252').body.toString('latin1'),
    src.toString('latin1').replace('<head>', '<head><meta charset="windows-1252">'));
});

test('neutralizes <base href> without breaking other links', () => {
  const src = `<base href="/x/"><a href="../documents/${A}">A</a><img src="i.png"><a href="#t">t</a>`;
  const { body } = rewritePage(Buffer.from(src), 'http://s/', 'index.html', new Set(['s']));
  assert.equal(body.toString(), `<a href="15/${A}.html">A</a><img src="http://s/x/i.png"><a href="#t">t</a>`);
});
