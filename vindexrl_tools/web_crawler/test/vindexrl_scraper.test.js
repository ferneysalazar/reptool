import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { localizePage, rootPage, scrape, docFile } from '../vindexrl_scraper.js';

const A = 'a159b132-d595-4643-9435-14a10fa29338';
const B = 'b259b132-d595-4643-9435-14a10fa29338';

test('rootPage makes a saved page work as index_{id}.html in the output root', () => {
  const { html } = localizePage(
    `<body><link href="/assets/x.css"><a href="../${B}/view?type=html&links#s1">B</a> see ../notes</body>`, 'http://s');
  const root = rootPage(html, A);
  assert.match(root, /href="assets\/x\.css"/);
  assert.ok(root.includes(`href="b2/${B}.html#s1"`));
  assert.ok(root.includes(`location.href = '' + id.slice(0, 2)`));
  assert.ok(root.includes('see ../notes'));
});

test('rootPage points PDF page images at the document folder', () => {
  assert.equal(rootPage(`<img src="${A}_files/p001.jpg">`, A), `<img src="a1/${A}_files/p001.jpg">`);
});

test('writes index_{id}.html per starting page; index.html list only with several', async () => {
  const out = await fs.mkdtemp(path.join(os.tmpdir(), 'vrl-'));
  try {
    for (const id of [A, B]) { // already saved, so no request is made
      await fs.mkdir(path.dirname(path.join(out, docFile(id))), { recursive: true });
      await fs.writeFile(path.join(out, docFile(id)), `<title>${id}</title><img src="../assets/l.png">`);
    }
    const root = async () => (await fs.readdir(out)).filter((f) => f.startsWith('index')).sort();
    const opts = { out, origin: 'http://127.0.0.1:1', log() {} };

    const one = await scrape([{ id: A }], opts);
    assert.equal(one.index, `index_${A}.html`);
    assert.deepEqual(await root(), [`index_${A}.html`]);
    assert.equal(await fs.readFile(path.join(out, one.index), 'utf8'), `<title>${A}</title><img src="assets/l.png">`);

    const two = await scrape([{ id: A }, { id: B }], opts);
    assert.equal(two.index, 'index.html');
    assert.deepEqual(await root(), ['index.html', `index_${A}.html`, `index_${B}.html`]);
    assert.ok((await fs.readFile(path.join(out, 'index.html'), 'utf8')).includes(`href="index_${B}.html"`));
  } finally {
    await fs.rm(out, { recursive: true });
  }
});
