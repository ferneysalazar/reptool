#!/usr/bin/env node
/**
 * crawler.js — downloads a site's document pages for offline browsing.
 *
 * Starting at an initial URL, it saves the page, follows every link shaped
 * like {base}/documents/{id_doc}, and repeats on each document until no new
 * ones are found. Those links are rewritten to the local files; every other
 * link is left untouched. See USAGE.md.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { parse } from 'parse5';

const DEFAULT_OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../results');
const RETRY_MAX = 3;
const TIMEOUT_MS = 30_000;

// UUID-like: five hex groups. Group lengths are deliberately not enforced.
// This also keeps ids safe to use as file names.
const DOC_PATH = /^(.*)\/documents\/([0-9a-f]{2,}(?:-[0-9a-f]+){4})\/?$/i;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Splits a document URL into its base and id. Returns null when the URL isn't
 * a /documents/{id_doc} page. The protocol is ignored in `base`, so http and
 * https links to the same site are equivalent.
 */
function parseDocUrl(url) {
  if (!/^https?:$/.test(url.protocol)) return null;
  const m = url.pathname.match(DOC_PATH);
  return m && { base: url.host + m[1], id: m[2].toLowerCase() };
}

/**
 * Base that document links must start with, derived from a page URL. If the
 * page is itself a document, the base is whatever precedes /documents/.
 */
export function baseOf(url) {
  return parseDocUrl(url)?.base ?? url.host + url.pathname.replace(/\/+$/, '');
}

/** Output path (POSIX, relative to the results folder): 15/159b132-….html */
export function docFile(id) {
  return `${id.slice(0, 2)}/${id}.html`;
}

/**
 * Finds the document links of a page and points them to local files.
 *
 * The page is handled as a latin1 string, which maps 1:1 to bytes, and only
 * the affected attributes are spliced, so the rest of the file stays identical
 * whatever its encoding.
 *
 * @param {Buffer} body      raw page
 * @param {string} pageUrl   final URL of the page, to resolve relative links
 * @param {string} fromFile  the page's own output path
 * @param {Set<string>} bases accepted bases (see baseOf)
 * @param {string} [headerCharset] charset from the Content-Type header
 * @returns {{body: Buffer, docs: Map<string,string>, otherDocs: string[]}}
 *   docs: id → URL; otherDocs: document-like links under a different base
 */
export function rewritePage(body, pageUrl, fromFile, bases, headerCharset) {
  const html = body.toString('latin1');
  const elements = [];
  (function walk(node) {
    if (node.tagName) elements.push(node);
    for (const child of node.childNodes ?? []) walk(child);
    if (node.content) walk(node.content); // <template>
  })(parse(html, { sourceCodeLocationInfo: true }));

  const attr = (el, name) => el.attrs.find((a) => a.name === name)?.value;
  const metas = elements.filter((e) => e.tagName === 'meta');
  const metaCharset = metas.map((e) => attr(e, 'charset')
    ?? attr(e, 'content')?.match(/charset=([\w-]+)/i)?.[1]).find(Boolean);

  let decoder;
  try { decoder = new TextDecoder(headerCharset ?? metaCharset ?? 'utf-8'); }
  catch { decoder = new TextDecoder('utf-8'); }
  const resolve = (value, base) => {
    try { return new URL(decoder.decode(Buffer.from(value, 'latin1')), base); }
    catch { return null; }
  };

  // <base href> would also redirect our relative local links to the web, so it
  // is removed and the page's other relative URLs are made absolute instead.
  const baseEl = elements.find((e) => e.tagName === 'base' && attr(e, 'href') !== undefined);
  const baseUrl = (baseEl && resolve(attr(baseEl, 'href'), pageUrl)?.href) || pageUrl;

  const edits = []; // { start, end, text }
  const docs = new Map();
  const otherDocs = [];
  if (baseEl?.sourceCodeLocation) {
    const { startOffset: start, endOffset: end } = baseEl.sourceCodeLocation;
    edits.push({ start, end, text: '' });
  }

  for (const el of elements) {
    if (el === baseEl) continue;
    for (const { name, value } of el.attrs) {
      const loc = el.sourceCodeLocation?.attrs?.[name];
      if (!loc || !['href', 'src', 'action'].includes(name)) continue;
      const url = resolve(value, baseUrl);
      if (!url) continue;

      let target = null;
      const doc = name === 'href' && ['a', 'area'].includes(el.tagName) && parseDocUrl(url);
      if (doc && bases.has(doc.base)) {
        const rel = path.posix.relative(path.posix.dirname(fromFile), docFile(doc.id));
        target = rel + url.hash;
        url.hash = '';
        if (!docs.has(doc.id)) docs.set(doc.id, url.href);
      } else {
        if (doc) otherDocs.push(url.href);
        if (baseEl && !value.startsWith('#')) target = url.href;
      }
      if (target !== null) {
        const text = `${name}="${target.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`;
        edits.push({ start: loc.startOffset, end: loc.endOffset, text });
      }
    }
  }

  // A charset sent only as an HTTP header is lost on disk: record it.
  if (headerCharset && !metaCharset) {
    const tag = (name) => elements.find((e) => e.tagName === name)?.sourceCodeLocation;
    const at = (tag('head')?.startTag ?? tag('html')?.startTag)?.endOffset
      ?? html.match(/^\s*<!doctype[^>]*>/i)?.[0].length ?? 0;
    edits.push({ start: at, end: at, text: `<meta charset="${headerCharset}">` });
  }

  let out = '';
  let pos = 0;
  for (const e of edits.sort((a, b) => a.start - b.start)) {
    out += html.slice(pos, e.start) + e.text;
    pos = e.end;
  }
  return { body: Buffer.from(out + html.slice(pos), 'latin1'), docs, otherDocs };
}

/**
 * Downloads an HTML page. Network errors, 429 and 5xx are retried; any other
 * HTTP error, or a non-HTML response, throws straight away.
 */
async function fetchPage(url) {
  for (let attempt = 1; ; attempt++) {
    let error;
    let retry = true;
    try {
      const res = await fetch(url, {
        headers: { accept: 'text/html,application/xhtml+xml' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      const type = res.headers.get('content-type') ?? '';
      if (res.ok && (!type || /html/i.test(type))) {
        return {
          body: Buffer.from(await res.arrayBuffer()),
          url: res.url,
          charset: type.match(/charset=["']?([\w-]+)/i)?.[1],
        };
      }
      await res.body?.cancel();
      retry = res.status === 429 || res.status >= 500;
      error = new Error(res.ok ? `not HTML (${type})` : `HTTP ${res.status}`);
    } catch (err) {
      error = new Error(err.cause?.message || err.cause?.code || err.message);
    }
    if (!retry || attempt >= RETRY_MAX) throw error;
    await sleep(1000 * attempt);
  }
}

/**
 * Crawls from startUrl and writes the local site to `out`.
 *
 * A failed document doesn't stop the crawl; it is reported in `failed`. A
 * failure on the initial page throws, since there is nothing to crawl.
 *
 * @returns {Promise<{entry: string, saved: number, failed: object[],
 *   skipped: number, otherDocs: string[]}>} skipped: found but over `max`
 */
export async function crawl(startUrl, {
  out = DEFAULT_OUT, base, concurrency = 3, delay = 0, max = Infinity, log = console.log,
} = {}) {
  const start = new URL(startUrl);
  start.hash = '';
  const startDoc = parseDocUrl(start);
  const entry = startDoc ? docFile(startDoc.id) : 'index.html';
  const bases = new Set([baseOf(base ? new URL(base) : start)]);

  const seen = new Set(startDoc ? [startDoc.id] : []);
  const queue = [];
  const failed = [];
  const otherDocs = new Set();
  let saved = 0;
  let skipped = 0;

  async function process({ url, file }, isStart = false) {
    const page = await fetchPage(url);
    // The site may redirect (e.g. to www.); its links then use the new host.
    if (isStart && !base) bases.add(baseOf(new URL(page.url)));
    if (page.url !== url) log(`  redirected: ${url} -> ${page.url}`);

    const result = rewritePage(page.body, page.url, file, bases, page.charset);
    const target = path.join(out, file);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, result.body);
    saved++;

    for (const [id, docUrl] of result.docs) {
      if (seen.has(id)) continue;
      seen.add(id);
      if (seen.size > max) skipped++;
      else queue.push({ url: docUrl, file: docFile(id) });
    }
    result.otherDocs.forEach((u) => otherDocs.add(u));
    log(`[${saved} saved, ${queue.length} queued] ${file}`);
  }

  await process({ url: start.href, file: entry }, true);
  if (startDoc) {
    await fs.writeFile(path.join(out, 'index.html'),
      `<!DOCTYPE html><meta charset="utf-8"><meta http-equiv="refresh" content="0; url=${entry}"><a href="${entry}">${entry}</a>\n`);
  }

  const active = new Set();
  while (queue.length || active.size) {
    while (queue.length && active.size < concurrency) {
      const item = queue.shift();
      const task = process(item)
        .catch((err) => {
          failed.push({ ...item, error: err.message });
          log(`  FAILED ${item.url}: ${err.message}`);
        })
        .then(() => delay && sleep(delay))
        .finally(() => active.delete(task));
      active.add(task);
    }
    await Promise.race(active);
  }
  return { entry, saved, failed, skipped, otherDocs: [...otherDocs] };
}

const USAGE = `Usage: node crawler.js <initial_url> [options]
  --base=<url>         prefix of the document links, if it isn't the initial URL
  --out=<folder>       output folder (default: ../results, next to this tool)
  --concurrency=<n>    parallel downloads (default: 3)
  --delay=<ms>         pause after each download, per worker (default: 0)
  --max=<n>            stop after n documents (default: no limit)`;

/** CLI entry: parses arguments, runs the crawl and prints the summary. */
async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: Object.fromEntries(['base', 'out', 'concurrency', 'delay', 'max']
      .map((name) => [name, { type: 'string' }])),
  });
  if (positionals.length !== 1) throw new Error(USAGE);
  for (const url of [positionals[0], values.base]) {
    if (url !== undefined && !(URL.canParse(url) && /^https?:/i.test(url))) {
      throw new Error(`Invalid URL (include http:// or https://): ${url}`);
    }
  }
  const number = (name, min) => {
    if (values[name] === undefined) return undefined;
    const n = Number(values[name]);
    if (!Number.isInteger(n) || n < min) throw new Error(`--${name} must be an integer >= ${min}`);
    return n;
  };
  const out = values.out ? path.resolve(values.out) : DEFAULT_OUT;

  const r = await crawl(positionals[0], {
    out, base: values.base,
    concurrency: number('concurrency', 1), delay: number('delay', 0), max: number('max', 1),
  });

  console.log(`\nSaved ${r.saved} page(s). Open: ${path.join(out, 'index.html')}`);
  if (r.skipped) console.log(`${r.skipped} more document(s) found but skipped by --max.`);
  if (r.saved === 1 && !r.failed.length && !r.skipped) {
    console.log('No document links were found on the initial page. If it builds its links with JavaScript, this tool cannot see them.');
  }
  if (r.otherDocs.length) {
    console.log(`${r.otherDocs.length} document link(s) under a different prefix were not followed, e.g. ${r.otherDocs[0]}\nUse --base=<prefix before /documents/> to include them.`);
  }
  if (r.failed.length) {
    console.log(`${r.failed.length} document(s) failed; links to them will not open locally:`);
    r.failed.forEach((f) => console.log(`  ${f.url}: ${f.error}`));
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.filename === await fs.realpath(process.argv[1])) {
  main().catch((err) => { console.error(err.message); process.exitCode = 1; });
}
