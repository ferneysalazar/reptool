# web_crawler — Usage Reference

Downloads a page and, recursively, every document linked from it as
`{initial_url}/documents/{id_doc}`, producing a folder that can be browsed offline.

```
npm install                                   # once
node crawler.js https://example.com
node crawler.js https://example.com/documents/<id_doc>
node crawler.js https://example.com/home --base=https://example.com
node crawler.js https://example.com --max=20  # quick trial
```

| Option | Default | |
|---|---|---|
| `--base=<url>` | the initial URL | Prefix that comes before `/documents/` |
| `--out=<folder>` | `../results` next to this tool | Output folder |
| `--concurrency=<n>` | 3 | Parallel downloads |
| `--delay=<ms>` | 0 | Pause after each download, per worker |
| `--max=<n>` | no limit | Maximum number of documents |

Output:

```
results/index.html                 initial page (or a redirect to it, if it is a document)
results/15/159b132-d595-....html   subfolder = first 2 characters of the id
```

- `id_doc` must look like a UUID (five hex groups).
- Links that don't match are not modified, so root-relative CSS/images
  (`/css/x.css`) don't load from the local files. Exception: pages with
  `<base href>`, whose relative URLs are made absolute.
- Pages must be server-rendered: JavaScript is not executed.
- A new run overwrites existing files; it does not delete old ones.
- Exits with code 1 if any document failed.

Tests: `npm test`

---

# vindexrl_scraper.js — vindexrl docbases (JavaScript app)

The vindexrl viewer (`http://169.58.7.11/documents/{docBaseId}/view?type=html&links&relat`)
builds its pages with JavaScript, so `crawler.js` can't read them. `vindexrl_scraper.js`
opens each HTML document in headless Chrome (Playwright) and saves the exact HTML the
app shows in its document frame, then follows every linked document recursively.

```
npm install                                                    # once (playwright)
node vindexrl_scraper.js "http://169.58.7.11/documents/a159b132-d595-4643-9435-14a10fa29338/view?type=html&links&relat"
node vindexrl_scraper.js a159b132-d595-4643-9435-14a10fa29338  # a bare id works too
node vindexrl_scraper.js --list=../docs/sololinks_normorgrama.json   # all 16 docbases
node vindexrl_scraper.js <id> --max=20                         # quick trial
```

| Option | Default | |
|---|---|---|
| `--list=<file.json>` | | JSON array of `{id, text}`: start from every id (text = name in index.html, when there are several) |
| `--out=<folder>` | `../results` | Output folder |
| `--concurrency=<n>` | 3 | Documents rendered in parallel |
| `--max=<n>` | no limit | Maximum number of documents |
| `--depth=<n>` | no limit | Link levels to follow: 0 = docbases only, 1 = + documents they link to, … |
| `--pdf-res=low\|medium\|high` | medium | PDF page images (~20 / 160 / 400 KB per page) |
| `--force` | | Download again documents already saved |
| `--no-relat` | | Don't apply the approved-only filter on the docbase pages |

Output:

```
results/index_{id}.html                the initial page itself (one per starting docbase)
results/index.html                     list of the starting docbases, only when there are several
results/a1/a159b132-….html             one file per document (subfolder = first 2 chars of id)
results/1a/1aeba296-…_files/p001.jpg   page images of a PDF document
results/assets/                        vrl-document.css, header logo
results/failed.json                    documents that failed in the last run
```

- Docbase pages are rendered with `&links&relat`, exactly as the app shows them to the
  public: rows not approved in document-supervision are hidden, and the
  "Normograma por Procesos" header is added. Linked documents use `&links`.
- Links followed: the document's own `../{id}/view?…` links and the database links
  (`/documentLinks`) the viewer draws in the text. Both open the local copy, offline.
- PDF documents: the API serves rendered pages, not the PDF file, so they are saved as
  a page of images. Links inside PDFs are not followed.
- What is saved is what the **server** has now (e.g. a docbase edited in `docs/` but not
  uploaded yet is saved in its server version).
- Progress lines show elapsed time and an estimate for the documents queued at that moment
  (`· 12:40 elapsed · ~25:10 left`). The queue grows as new links are found, so the
  estimate can grow too; it is exact only when no new documents appear.
- Each document id is downloaded once per run, however many documents link to it.
- Resumable: documents already in the output folder are kept without any request to the
  server (their links are still followed). Ctrl+C stops after the documents in progress
  (a second Ctrl+C quits at once); run the same command again to continue or retry failures.
- Documents marked as HTML whose content the server doesn't have (404) fail in about a
  second and are listed in `failed.json` (written as the run goes).
- The server holds ~92,000 documents and links spread fast (668 documents already link to
  6,500+ more), so a run without `--depth` can take days and tens of GB.
- Links to the placeholder id `0123456` are not documents and stay pointing to the site.
