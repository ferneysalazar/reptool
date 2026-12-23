import test from 'node:test';
import assert from 'node:assert/strict';
import { localizePage, rootPage } from '../vindexrl_scraper.js';

const A = 'a159b132-d595-4643-9435-14a10fa29338';
const B = 'b259b132-d595-4643-9435-14a10fa29338';

test('rootPage makes a saved page work as index.html in the output root', () => {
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
