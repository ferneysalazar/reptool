#!/usr/bin/env node
/**
 * vindexrl_scraper.js — saves vindexrl docbase pages, and every document they
 * link to (recursively), as an offline site.
 *
 * The vindexrl viewer is a JavaScript app, so each HTML document is opened in
 * headless Chrome and the exact HTML the app builds for its document iframe
 * (supervision filtering, "Normograma por Procesos" header, link
 * reconstruction) is saved. PDF documents are saved as a page of images,
 * since the API serves rendered pages, not the PDF file. See USAGE.md.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { chromium } from 'playwright';

const DEFAULT_OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../results');
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const UUID_RE = new RegExp(`^${UUID}$`, 'i');
const RENDER_TIMEOUT_MS = 60_000;
const RETRY_MAX = 3;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** 75 s → "1:15", 3725 s → "1:02:05" */
export function hms(seconds) {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const mm = h ? String(m).padStart(2, '0') : String(m);
  return (h ? `${h}:` : '') + `${mm}:${String(r).padStart(2, '0')}`;
}
export const docFile = (id) => `${id.slice(0, 2)}/${id}.html`;
export const indexFile = (id) => `index_${id}.html`;
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** Accepts a docbase URL (…/documents/{id}/view?…) or a bare id. */
export function parseStart(arg) {
  const m = arg.match(new RegExp(`(?:^|/documents/)(${UUID})(?:[/?#]|$)`, 'i'));
  if (!m) throw new Error(`Not a docbase id or /documents/{id} URL: ${arg}`);
  let origin = null;
  if (/^https?:\/\//i.test(arg)) origin = new URL(arg).origin;
  return { id: m[1].toLowerCase(), origin };
}

async function fetchRetry(url, as = 'json') {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      if (!res.ok) {
        const err = new Error(`HTTP ${res.status} ${url}`);
        err.retry = res.status === 429 || res.status >= 500;
        throw err;
      }
      return as === 'json' ? await res.json() : Buffer.from(await res.arrayBuffer());
    } catch (err) {
      if (err.retry === false || attempt >= RETRY_MAX) throw err;
      await sleep(1500 * attempt);
    }
  }
}

/**
 * Turns the app's iframe HTML into a standalone local page.
 *  - assets on the site (vrl-document.css, the header logo…) → ../assets/…
 *  - raw document links ../{id}/view?…#x → ../{2}/{id}.html#x
 *  - the viewer's postMessage navigation → a local page load
 * Returns the page and the ids it links to (raw links + window.__vrlLinks).
 */
export function localizePage(html, origin) {
  const ids = new Set();
  const assets = new Set();

  html = html.split(origin + '/').join('/'); // make site URLs root-relative
  html = html.replace(/(["'(])\/((?:assets\/)?[\w.\-/]+\.(?:css|png|jpe?g|svg|gif|webp|woff2?))(?=["')?#])/gi,
    (all, q, p) => { assets.add(p); return `${q}../assets/${p.replace(/^assets\//, '')}`; });

  html = html.replace(new RegExp(`href="(?:[^"]*/)?(${UUID})/view(?:\\?[^"#]*)?(#[^"]*)?"`, 'gi'),
    (all, id, hash = '') => {
      id = id.toLowerCase();
      ids.add(id);
      return `href="../${docFile(id)}${hash}"`;
    });

  const linksJson = html.match(/window\.__vrlLinks = (.*?); window\.__vrlLinkTypes/s)?.[1];
  if (linksJson) {
    try {
      for (const link of JSON.parse(linksJson)) {
        for (const t of link.targets ?? []) {
          if (UUID_RE.test(t.target_document_id ?? '')) ids.add(t.target_document_id.toLowerCase());
        }
      }
    } catch { /* leave ids from raw links only */ }
  }

  const shim = `<script>/* offline navigation (vindexrl_scraper) */
window.addEventListener('message', function (e) {
  var d = e.data || {};
  if (d.type === 'vrl-navigate' && /^${UUID}$/i.test(d.docId || '')) {
    var id = d.docId.toLowerCase();
    location.href = '../' + id.slice(0, 2) + '/' + id + '.html';
  }
});
<\/script>`;
  html = /<\/body>/i.test(html) ? html.replace(/<\/body>(?![\s\S]*<\/body>)/i, `${shim}\n</body>`) : html + shim;
  return { html, ids, assets };
}

/**
 * Copy of a saved page ({2}/{id}.html) that works from the output root, as
 * index_{id}.html: ../x → x, and a PDF's {id}_files/… → {2}/{id}_files/…
 */
export function rootPage(html, id) {
  return html
    .replace(/(["'(])\.\.\//g, '$1')
    .split(`"${id}_files/`).join(`"${id.slice(0, 2)}/${id}_files/`);
}

/** Builds the offline page for a PDF document from its rendered page images. */
function pdfPage(meta, id, pages) {
  const imgs = pages.map((f, i) => `<img src="${f}" alt="Página ${i + 1}" loading="lazy">`).join('\n');
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="UTF-8"><title>${esc(meta?.docname || id)}</title>
<style>body{margin:0;background:#525659;font-family:sans-serif}h1{margin:0;padding:10px 16px;font-size:15px;color:#fff;background:#1e2d4a}
img{display:block;max-width:min(100%,1000px);margin:12px auto;background:#fff;box-shadow:0 2px 8px #0006}</style></head>
<body><h1>${esc(meta?.docname || id)}</h1>
${imgs || '<p style="color:#fff;padding:16px">Sin páginas disponibles.</p>'}
</body></html>
`;
}

export async function scrape(starts, {
  out = DEFAULT_OUT, origin = 'http://169.58.7.11', concurrency = 3, max = Infinity,
  depth: maxDepth = Infinity, force = false, pdfRes = 'medium', relat = true, log = console.log,
} = {}) {
  const api = `${origin}/api1/api`;
  const browser = await chromium.launch({ handleSIGINT: false }); // Ctrl+C is handled below
  const context = await browser.newContext();
  const startIds = new Set(starts.map((s) => s.id));
  const seen = new Set();
  const queue = [];
  const failed = [];
  const savedAssets = new Set();
  const meta = new Map();
  let saved = 0, kept = 0, skipped = 0, beyondDepth = 0;
  const t0 = Date.now();
  // Elapsed time and an estimate for the documents queued right now, from the
  // average pace of the downloads so far (the queue grows as links are found,
  // so the estimate grows with it). Kept files take no time and aren't counted.
  const progress = () => {
    const elapsed = (Date.now() - t0) / 1000;
    const done = saved + failed.length;
    const eta = done >= 5 ? ` · ~${hms((queue.length * elapsed) / done)} left` : '';
    return `[${saved} saved, ${kept} kept, ${queue.length} queued · ${hms(elapsed)} elapsed${eta}]`;
  };
  const failedFile = path.join(out, 'failed.json');
  await fs.mkdir(out, { recursive: true });

  // Each id is queued once per run, however many documents link to it.
  // depth: 0 = docbase, 1 = linked from a docbase, … (queue is breadth-first).
  const enqueue = (id, depth) => {
    if (seen.has(id)) return;
    if (depth > maxDepth) { beyondDepth++; return; }
    seen.add(id);
    if (seen.size > max) skipped++;
    else queue.push({ id, depth });
  };
  const fail = async (id, error) => {
    failed.push({ id, error });
    log(`  FAILED ${id}: ${error}`);
    await fs.writeFile(failedFile, JSON.stringify(failed, null, 2) + '\n'); // kept current if the run is stopped
  };
  const notRetryable = (msg) => Object.assign(new Error(msg), { retry: false });

  async function saveAsset(p) {
    if (savedAssets.has(p)) return;
    savedAssets.add(p);
    const target = path.join(out, 'assets', p.replace(/^assets\//, ''));
    try {
      await fs.access(target);
    } catch {
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, await fetchRetry(`${origin}/${p}`, 'buffer'));
    }
  }

  async function renderHtml(id) {
    const page = await context.newPage();
    try {
      const flags = '&links' + (relat && startIds.has(id) ? '&relat' : '');
      await page.goto(`${origin}/documents/${id}/view?type=html${flags}`, { waitUntil: 'domcontentloaded' });
      // The app shows either the document frame or an error message.
      const frame = page.locator('iframe[title="Document"]');
      const error = page.locator('div.flex-1.items-center.justify-center.text-slate-400');
      await frame.or(error).first().waitFor({ state: 'attached', timeout: RENDER_TIMEOUT_MS });
      if (await frame.count()) return await frame.getAttribute('srcdoc');
      throw notRetryable(`the viewer shows an error: ${(await error.first().innerText()).trim()}`);
    } finally {
      await page.close();
    }
  }

  async function processDoc({ id, depth }) {
    const file = path.join(out, docFile(id));
    if (!force) {
      try {
        // Already saved by an earlier run: only read its links to keep crawling.
        const old = await fs.readFile(file, 'utf8');
        for (const m of old.matchAll(new RegExp(`href="\\.\\./[0-9a-f]{2}/(${UUID})\\.html`, 'gi'))) enqueue(m[1].toLowerCase(), depth + 1);
        const lj = old.match(/window\.__vrlLinks = (.*?); window\.__vrlLinkTypes/s)?.[1];
        if (lj) try { JSON.parse(lj).forEach((l) => (l.targets ?? []).forEach((t) => UUID_RE.test(t.target_document_id ?? '') && enqueue(t.target_document_id.toLowerCase(), depth + 1))); } catch {}
        meta.set(id, { docname: old.match(/<title>(.*?)<\/title>/s)?.[1] });
        kept++;
        log(`${progress()} kept ${docFile(id)}`);
        return;
      } catch { /* not there yet */ }
    }

    const m = await fetchRetry(`${api}/documents/${id}`);
    meta.set(id, m);
    await fs.mkdir(path.dirname(file), { recursive: true });

    if (m.hasHtmlFile || !m.hasPdfFile) {
      // Some documents are marked hasHtmlFile but the server has no content:
      // detect that in a fraction of a second instead of waiting for the viewer.
      const res = await fetch(`${api}/html/documents/${id}/content`, { signal: AbortSignal.timeout(60_000) });
      await res.body?.cancel();
      if (res.status === 404) throw new Error('HTML content missing on the server (404)');
      let srcdoc;
      for (let attempt = 1; ; attempt++) {
        try { srcdoc = await renderHtml(id); break; } catch (err) {
          if (err.retry === false || attempt >= RETRY_MAX) throw new Error(`render failed: ${err.message.split('\n')[0]}`);
          await sleep(2000 * attempt);
        }
      }
      if (!srcdoc) throw new Error('the viewer produced no document');
      const { html, ids, assets } = localizePage(srcdoc, origin);
      for (const a of assets) await saveAsset(a).catch((err) => log(`  asset not saved ${a}: ${err.message}`));
      const titled = /<title>/i.test(html) ? html
        : html.replace(/<head(\s[^>]*)?>/i, (h) => `${h}\n<title>${esc(m.docname || id)}</title>`);
      await fs.writeFile(file, titled);
      ids.forEach((x) => enqueue(x, depth + 1));
    } else {
      const info = await fetchRetry(`${api}/pdf/documents/${id}/documentFileInfo`).catch(() => ({}));
      const total = Number(info.totalPages) || 0;
      const dir = `${id}_files`;
      await fs.mkdir(path.join(path.dirname(file), dir), { recursive: true });
      const pages = [];
      for (let n = 1; n <= total; n++) {
        const img = `${dir}/p${String(n).padStart(3, '0')}.jpg`;
        await fs.writeFile(path.join(path.dirname(file), img),
          await fetchRetry(`${api}/pdf/documents/${id}/pages/${n}?res=${pdfRes}`, 'buffer'));
        pages.push(img);
      }
      await fs.writeFile(file, pdfPage(m, id, pages));
    }
    saved++;
    log(`${progress()} ${docFile(id)}`);
  }

  let stopping = false;
  const onSigint = () => {
    if (stopping) return;
    stopping = true;
    log('\nStopping: finishing the documents in progress (Ctrl+C again to quit now)…');
    process.once('SIGINT', () => process.exit(130));
  };
  process.once('SIGINT', onSigint);
  try {
    await fs.writeFile(failedFile, '[]\n');
    starts.forEach((s) => enqueue(s.id, 0));
    const active = new Set();
    while ((queue.length && !stopping) || active.size) {
      while (queue.length && !stopping && active.size < concurrency) {
        const item = queue.shift();
        const task = processDoc(item)
          .catch((err) => fail(item.id, err.message))
          .finally(() => active.delete(task));
        active.add(task);
      }
      await Promise.race(active);
    }
  } finally {
    process.off('SIGINT', onSigint);
    await browser.close();
  }

  // index_{id}.html: each initial page itself, in the output root. With several
  // starting docbases, index.html is also written: a list of links to them.
  const indexes = [];
  for (const id of startIds) {
    const html = await fs.readFile(path.join(out, docFile(id)), 'utf8').catch(() => null);
    if (html === null) continue; // not saved: reported in failed.json
    await fs.writeFile(path.join(out, indexFile(id)), rootPage(html, id));
    indexes.push(indexFile(id));
  }
  if (startIds.size > 1) {
    const list = starts.map((s) => {
      const name = s.name || meta.get(s.id)?.summary || meta.get(s.id)?.docname || s.id;
      return `<li><a href="${indexes.includes(indexFile(s.id)) ? indexFile(s.id) : docFile(s.id)}">${esc(name)}</a></li>`;
    }).join('\n');
    await fs.writeFile(path.join(out, 'index.html'), `<!DOCTYPE html>
<html lang="es"><head><meta charset="UTF-8"><title>Normograma por Procesos</title>
<style>body{font-family:sans-serif;max-width:800px;margin:40px auto;color:#1e2d4a}li{margin:6px 0}a{color:#1a5276}</style></head>
<body><h1>Normograma por Procesos</h1><ul>
${list}
</ul></body></html>
`);
    indexes.unshift('index.html');
  }
  return { index: indexes[0], saved, kept, failed, skipped, beyondDepth, stopped: stopping, pending: queue.length, total: seen.size };
}

const USAGE = `Usage: node vindexrl_scraper.js <docbase url or id>... [options]
  --list=<file.json>   also start from every {id, text} in this JSON array
  --out=<folder>       output folder (default: ../results)
  --concurrency=<n>    documents rendered in parallel (default: 3)
  --max=<n>            stop after n documents (default: no limit)
  --depth=<n>          follow links up to n levels from the docbases (default: no limit)
  --pdf-res=<low|medium|high>  PDF page image quality (default: medium)
  --force              re-download documents already saved
  --no-relat           don't apply the approved-only filter on docbase pages`;

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      list: { type: 'string' }, out: { type: 'string' }, concurrency: { type: 'string' },
      max: { type: 'string' }, depth: { type: 'string' }, 'pdf-res': { type: 'string' }, force: { type: 'boolean' },
      'no-relat': { type: 'boolean' },
    },
  });
  const starts = positionals.map(parseStart);
  if (values.list) {
    for (const d of JSON.parse(await fs.readFile(values.list, 'utf8'))) {
      starts.push({ ...parseStart(d.id), name: d.text });
    }
  }
  if (!starts.length) throw new Error(USAGE);
  const number = (name, min) => {
    if (values[name] === undefined) return undefined;
    const n = Number(values[name]);
    if (!Number.isInteger(n) || n < min) throw new Error(`--${name} must be an integer >= ${min}`);
    return n;
  };
  if (values['pdf-res'] && !['low', 'medium', 'high'].includes(values['pdf-res'])) throw new Error(USAGE);
  const out = values.out ? path.resolve(values.out) : DEFAULT_OUT;
  const t0 = Date.now();
  const r = await scrape(starts, {
    out, origin: starts.find((s) => s.origin)?.origin, concurrency: number('concurrency', 1),
    max: number('max', 1), depth: number('depth', 0), force: !!values.force, pdfRes: values['pdf-res'], relat: !values['no-relat'],
  });
  console.log(`\nDone in ${hms((Date.now() - t0) / 1000)}: ${r.saved} saved, ${r.kept} already there, ${r.failed.length} failed.`);
  if (r.skipped) console.log(`${r.skipped} more document(s) found but skipped by --max.`);
  if (r.beyondDepth) console.log(`${r.beyondDepth} link(s) to documents beyond --depth were not followed.`);
  if (r.stopped) console.log(`Stopped by Ctrl+C with ${r.pending} document(s) still queued: run the same command again to continue.`);
  if (r.index) console.log(`Open: ${path.join(out, r.index)}`);
  if (r.failed.length) {
    console.log(`Failed (also in failed.json; run again to retry them):`);
    r.failed.forEach((f) => console.log(`  ${f.id}: ${f.error}`));
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.filename === await fs.realpath(process.argv[1])) {
  main().catch((err) => { console.error(err.message); process.exitCode = 1; });
}
