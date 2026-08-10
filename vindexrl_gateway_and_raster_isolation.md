# vindexrl: API gateway + raster-saturation isolation

Companion document to `task1.txt` (questions 2, 3 and 5). Records what changed, why, and how
to deploy and roll it back. Spans three independent git repositories — `vindexrl`,
`vindexrl_raster`, `vindexrl_web` — plus a new Apache config that lives in `vindexrl_web`.

- Date: 2026-08-10
- Scope: `vindexrl`, `vindexrl_raster`, `vindexrl_web`. `vindexrl_ocr` is unaffected — it was
  already internal-only (called only by `vindexrl_raster`, never by the browser) and stays that way.
- Not scoped: Q1 (call-graph audit) and Q4 (pm2 vs Docker) were answered as analysis only, no
  code changed for those. See "Background" below for the short version.

---

## 1. Background — why these changes

Four questions from `task1.txt` drove this work:

**Q1 — who calls `vindexrl_raster`?** Only `vindexrl_web`. The backend (`vindexrl`) never
called it directly. But `vindexrl_raster` itself calls *out* to two other services:
`upsertDocumentContent()` → `PUT vindexrl/api/documents/:docId/content` (pushes extracted
text for search indexing), and `ocrImage()` → `POST vindexrl_ocr/ocr/image` (proxies the
on-demand rectangle-OCR feature). This confirmed the real topology is `web → raster`,
`raster → vindexrl`, `raster → ocr` — informing where the gateway and the endpoint moves
below needed to happen.

**Q2 — API gateway.** Approved as a reverse-proxy (Apache), not a new Node service, to avoid
adding another process on an 11GB box with no redundancy (Q4). See §2.

**Q3 — raster saturation isolating the rest of the app.** Root cause: `vindexrl_raster`'s
BullMQ workers were imported directly into the same process as its Express API
(`app.js` used to `import '../src/workers/rasterWorker.js'` etc.), so a saturated
raster/content-sync pipeline could starve the API process — including its plain read
endpoints — since they shared one event loop and memory budget. Fixed two ways, both
implemented: split the worker into its own process (§3), and move the plain-read endpoints to
`vindexrl` (§4).

**Q4 — pm2 vs Docker.** Answered as analysis only: stay on pm2 for this single-host,
no-redundancy stage; revisit Docker if/when a second host or dependency-isolation pain
(Python `vindexrl_ocr` vs. Node native deps) shows up. No code change.

**Q5 — merge services or keep separate; how to build the gateway.** Keep `vindexrl`,
`vindexrl_raster`, `vindexrl_ocr` separate (different runtimes/resource profiles — merging
would undo the isolation in §3/§4). Gateway built as reverse-proxy config, not a new service.

---

## 2. API gateway (Q2/Q5)

**New file:** `vindexrl_web/deploy/apache-vindexrl.conf`

An Apache vhost that is the *only* thing the browser talks to. It serves the built SPA
(`npm run build` output) and reverse-proxies API calls to the backend processes running on
`127.0.0.1`:

```
/api1/*  ->  http://127.0.0.1:3000/*   (vindexrl)
/api2/*  ->  http://127.0.0.1:3001/*   (vindexrl_raster)
```

This matches prefixes the frontend was *already* configured to call
(`vindexrl_web/.env.production`: `VITE_API_BASE_URL=/api1/api`,
`VITE_RASTER_BASE_URL=/api2/api/`) — that convention existed before this change, but no
reverse-proxy config actually implemented it anywhere in the repos. The existing
`vindexrl_web/nginx.conf` (used by the repo's `Dockerfile`) is a separate, older artifact with
stale path rules (`/entity-type/`, `/theme/`, etc. — routes that predate the current
`/api1`/`/api2` convention) and a `docker-compose`-style `backend:3000` hostname that has no
matching compose file in this repo. It was left untouched — production here runs via Apache +
pm2, not this Docker path (see Q4) — but it's worth knowing it's stale if you ever revive the
Docker deployment route.

Design choice: the proxy rule strips only the leading `/apiN` segment; everything after
(including each backend's own `/api` mount point) passes through unchanged. That means no
per-route mapping has to live in the gateway config, and it's also why the endpoint moves in
§4 needed zero gateway changes — `vindexrl` picking up new routes under `/api/pdf`,
`/api/html`, `/api/vault` "just works" through the existing `/api1 → :3000` rule.

`vindexrl_ocr` (port 3002 by convention) is **not** proxied — it's never called by the
browser, only server-to-server by `vindexrl_raster`.

### Install on the production host

```bash
sudo a2enmod proxy proxy_http rewrite headers
sudo cp vindexrl_web/deploy/apache-vindexrl.conf /etc/apache2/sites-available/vindexrl.conf
# edit ServerName and DocumentRoot in that file first — they're placeholders
sudo a2ensite vindexrl
sudo a2dissite 000-default   # if it was still serving the default page on :80
sudo systemctl reload apache2
```

---

## 3. Raster worker split into its own process (Q3)

**New file:** `vindexrl_raster/src/worker.js`
**Changed:** `vindexrl_raster/src/app.js`, `package.json`
**New file:** `vindexrl_raster/ecosystem.config.cjs`

`app.js` no longer imports `workers/rasterWorker.js` / `workers/contentSyncWorker.js`. Those
now live behind a new entrypoint, `src/worker.js`, which does nothing but load env and import
the two worker modules (they're self-starting — each already calls `.run()` at module load).

```js
// vindexrl_raster/src/worker.js
import './loadEnv.js';
import './workers/rasterWorker.js';
import './workers/contentSyncWorker.js';
```

The API process and the worker process now share only Postgres and Redis, not a Node process
— a saturated `pdftoppm`/`sharp` pipeline (or a stuck `vindexrl_ocr` call from
`contentSyncWorker.js`) can no longer starve the Express API's event loop or memory. This is
the direct fix for "raster is saturating and halting" from `task1.txt` Q3 — independent of,
and complementary to, the endpoint moves in §4.

`package.json` gained two scripts (`start:worker`, `dev:worker`) alongside the existing
`start`/`dev` (which remain the API-only entrypoint).

`ecosystem.config.cjs` is a new pm2 process file with two apps:

```js
module.exports = {
  apps: [
    { name: 'vindexrl-raster-api',    script: 'src/app.js' },
    { name: 'vindexrl-raster-worker', script: 'src/worker.js', max_memory_restart: '800M' },
  ],
};
```

It's `.cjs` (not `.js`) deliberately: `package.json` declares `"type": "module"` for the
rest of this ESM project, and pm2's own ecosystem-file format is CommonJS — Node would fail to
parse a plain `.js` file as ESM here. `max_memory_restart` on the worker matches the existing
`concurrency: 1` note in `rasterWorker.js` (two concurrent `pdftoppm`+`sharp` pipelines were
already known to exceed a 1GB limit) — the worker restarts itself before drifting into an
OOM-kill at an arbitrary point instead.

### Deploy change required

Previously: one pm2 process (`pm2 start src/app.js --name vindexrl-raster`).
Now: **two** processes, via the ecosystem file:

```bash
cd vindexrl_raster
pm2 start ecosystem.config.cjs
pm2 save
```

If a single `vindexrl-raster` pm2 process already exists in production, stop/delete it first
(`pm2 delete vindexrl-raster`) before starting the two new ones, or you'll double-run the
worker loop against the same Redis queue.

---

## 4. Raster read-endpoints moved to `vindexrl` (Q3)

The remaining half of the Q3 fix: endpoints that only ever read (Postgres or the vault
filesystem) moved from `vindexrl_raster` to `vindexrl`, so they no longer share *any* process
or codebase with the raster pipeline — not just a different pm2 process (§3), but a different
service entirely. `vindexrl_raster` now serves only the two endpoints that are genuinely
coupled to its pipeline: upload (enqueues the job) and rectangle-OCR (crops with `sharp`, then
calls `vindexrl_ocr`).

### Endpoint ownership: before → after

| Endpoint | Before | After | Nature |
|---|---|---|---|
| `POST /pdf/documents/:docId/upload` | `vindexrl_raster` | `vindexrl_raster` (unchanged) | Pipeline producer |
| `POST /html/documents/:docId/upload` | `vindexrl_raster` | `vindexrl_raster` (unchanged) | Pipeline producer |
| `POST /pdf/docPageRectangleOcr` | `vindexrl_raster` | `vindexrl_raster` (unchanged) | Uses `sharp` + calls `vindexrl_ocr` |
| `GET /pdf/documents/:docId` | `vindexrl_raster` | **`vindexrl`** | Postgres read |
| `GET /pdf/documents/:docId/documentFileInfo` | `vindexrl_raster` | **`vindexrl`** | Postgres read |
| `GET /pdf/processing` | `vindexrl_raster` | **`vindexrl`** | Postgres read |
| `GET /pdf/documents/:docId/pages/:pageNumber` | `vindexrl_raster` | **`vindexrl`** | Vault file read (highest-volume raster read) |
| `GET /html/documents/:docId` | `vindexrl_raster` | **`vindexrl`** | Postgres read |
| `GET /html/documents/:docId/documentFileInfo` | `vindexrl_raster` | **`vindexrl`** | Postgres read |
| `GET /html/documents/:docId/content` | `vindexrl_raster` | **`vindexrl`** | Vault file read |
| `GET /vault/stats` | `vindexrl_raster` | **`vindexrl`** | Postgres read + vault disk walk |

Request/response shapes are byte-for-byte identical to what `vindexrl_raster` used to return —
this is a relocation, not a redesign, so nothing downstream of the API had to change behavior.

### How `vindexrl` reaches raster's data

Two new pieces of shared infrastructure in `vindexrl`, both read-only:

**`src/rasterDb.js`** — a second `pg.Pool`, separate from the app's own `src/db.js` pool,
pointed at the `vindexrl_raster` Postgres database. It reuses the `vindexrl_raster` role's own
credentials rather than creating a new one, since that role's `search_path` is already set at
the role level (`ALTER ROLE vindexrl_raster SET search_path TO vindexrl_raster` in
`vindexrl_raster/schema.sql`) — so unqualified table names (`docs_raster`, `docs_html`)
resolve correctly here with no extra schema-qualification. Deliberately does **not**
`process.exit()` on an idle-client error the way `src/db.js` does for the main pool — a
hiccup on this secondary connection should degrade only the raster-read routes, not take down
document/theme/entity endpoints too. That's the whole point of the isolation.

**`src/utils/rasterStoragePaths.js`** — mirrors `vindexrl_raster/src/utils/storagePaths.js`'s
sharding logic (`vault/<first-2-hex-of-docId>/<docId>`) so `vindexrl` can resolve the same
on-disk paths. Works because both services run on the same host and share the same vault
filesystem — this is a same-host assumption, see §6.

New route/controller files in `vindexrl` (same Router/controller/`next(err)` conventions as
the rest of the app):

```
src/rasterDb.js
src/utils/rasterStoragePaths.js
src/controllers/pdfDocument.js    (getDocument, getDocumentFileInfo, getProcessingSummary, getPage)
src/controllers/htmlDocument.js   (getDocument, getDocumentFileInfo, getContent)
src/controllers/vault.js          (getStats)
src/routes/pdfDocuments.js        -> mounted at /api/pdf
src/routes/htmlDocuments.js       -> mounted at /api/html
src/routes/vault.js               -> mounted at /api/vault
```

`src/routes/index.js` mounts them alongside the existing routes:

```js
router.use('/pdf', pdfDocumentsRoutes);
router.use('/html', htmlDocumentsRoutes);
router.use('/vault', vaultRoutes);
```

### New env vars required (`vindexrl/.env`)

```bash
# Second, read-only connection to vindexrl_raster's own database
RASTER_DB_HOST=localhost
RASTER_DB_PORT=5432
RASTER_DB_DATABASE=vindexrl_raster
RASTER_DB_USER=vindexrl_raster
RASTER_DB_PASSWORD=vindexrl

# Shared vault filesystem — must be the same path vindexrl_raster's STORAGE_VOLUME_PATH
# points at, on the same host
RASTER_STORAGE_VOLUME_PATH=/home/ferney/temp/legal-storage-vault
```

**On production**, `RASTER_STORAGE_VOLUME_PATH` must be set to the *real* vault path — the
value above was copied from local dev and is almost certainly wrong for prod. Same
network/host reachability applies to `RASTER_DB_HOST` if Postgres isn't on `localhost` there.

### Changes on the `vindexrl_raster` side

- `src/routes/pages.js` **renamed to `src/routes/ocr.js`** and stripped down to just
  `POST /docPageRectangleOcr` (its only remaining, pipeline-coupled route). Renamed because
  "pages.js" no longer fit — it doesn't serve pages anymore.
- `src/routes/htmlDocuments.js` and `src/routes/vault.js` **deleted** — every route they held
  moved to `vindexrl`, so nothing was left in them.
- `src/app.js` updated: removed the router imports/mounts for the two deleted files, and the
  worker imports (§3). Now mounts only `ocrRouter`, `uploadRouter`, `htmlUploadRouter`.

### Changes on the `vindexrl_web` side

`src/services/api.js`: `rasterDocs`, `pdfProcessing`, `vaultStats`, `rasterPages` (both `.url`
and `.get`), `documentPdf.info`, `documentHtml.info`, and `documentHtml.getContent` now build
their URLs from `BASE` instead of `BASE_RASTER`. `documentPdf.upload`, `documentHtml.upload`,
and `pdfOcr.rectangle` are unchanged — still `BASE_RASTER`, since those three remain coupled
to the raster pipeline. No env var changes needed here: `BASE` (`vindexrl_web/.env.production`
→ `/api1/api`) already resolves through the gateway to `vindexrl`, which now happens to also
serve these routes.

---

## 5. Files changed, by repo

**`vindexrl`**
- Modified: `.env`, `CHANGELOG.md`, `src/routes/index.js`
- Added: `src/rasterDb.js`, `src/utils/rasterStoragePaths.js`, `src/controllers/pdfDocument.js`,
  `src/controllers/htmlDocument.js`, `src/controllers/vault.js`, `src/routes/pdfDocuments.js`,
  `src/routes/htmlDocuments.js`, `src/routes/vault.js`

**`vindexrl_raster`**
- Modified: `CHANGELOG.md`, `package.json`, `src/app.js`
- Added: `src/worker.js`, `ecosystem.config.cjs`, `src/routes/ocr.js`
- Deleted: `src/routes/pages.js`, `src/routes/htmlDocuments.js`, `src/routes/vault.js`
- *Not part of this change* (pre-existing local modifications, left as-is): `schema.sql`,
  `src/services/vindexrlClient.js` — unrelated edits already present before this work started.

**`vindexrl_web`**
- Modified: `CHANGELOG.md`, `src/services/api.js`
- Added: `deploy/apache-vindexrl.conf`

Full detail (exact code) is in each repo's own `CHANGELOG.md` under `## [Unreleased]`, and in
this session's diffs — nothing here has been committed; that's a separate, explicit step.

---

## 6. Known limitations / things to watch

- **Same-host assumption.** `vindexrl` reading `RASTER_STORAGE_VOLUME_PATH` directly only
  works because `vindexrl` and `vindexrl_raster` run on the same host today. If they're ever
  split across hosts, page-image/HTML-content serving would need a shared network mount (NFS
  etc.) or would have to move back behind a proxy — this doc's design isn't host-independent.
- **Shared DB credentials.** `vindexrl`'s `rasterDb.js` reuses `vindexrl_raster`'s own
  Postgres role rather than a dedicated read-only role. Fine for now (only `SELECT`s are ever
  issued from that pool), but if you want defense-in-depth, create a
  `vindexrl_raster_readonly` role with `SELECT`-only grants and point `RASTER_DB_USER`/
  `RASTER_DB_PASSWORD` at it instead — no code change needed, just new credentials.
  `rasterDb.js`'s SELECT-only usage should be kept true if this is ever revisited.
- **pm2 process count changed.** Anything that assumed "one raster process" (monitoring,
  restart scripts, `pm2 list` dashboards) needs to know about `vindexrl-raster-worker` as a
  second, separate entry now.
- **Duplicated sharding logic.** `getDocDir`/`shardFor` now exists in two places
  (`vindexrl_raster/src/utils/storagePaths.js` and `vindexrl/src/utils/rasterStoragePaths.js`).
  If the sharding scheme ever changes, both need updating — there's no shared package between
  these repos to prevent drift.
- **`vindexrl_web/nginx.conf` is stale**, unrelated to this change, and was left untouched —
  see the note in §2 if the Docker deployment path is ever revived.

---

## 7. Deployment checklist (production)

Order matters — do this in one maintenance window, not piecemeal, since `vindexrl_web`'s
`api.js` now expects the new routes to exist on `vindexrl` before it'll work correctly:

1. Deploy `vindexrl`: pull the new code, set `RASTER_DB_*` and `RASTER_STORAGE_VOLUME_PATH` in
   its `.env` (real prod values, not the placeholders above), verify it can reach the
   `vindexrl_raster` Postgres database and read the vault path, restart the pm2 process.
2. Deploy `vindexrl_raster`: pull the new code, stop/delete the old single pm2 process, start
   both apps from `ecosystem.config.cjs`, verify both come up (`pm2 status`) and the worker
   picks up its startup reconciliation (`reconcileOrphanedProcessing` /
   `reconcileOrphanedContentSync` logs).
3. Deploy `vindexrl_web`: rebuild (`npm run build`) with the existing `.env.production`
   (unchanged), redeploy the static output to wherever Apache's `DocumentRoot` points.
4. Install/enable `apache-vindexrl.conf` (§2) if it isn't already the live vhost config.
5. Smoke test through the real gateway origin (not by hitting `:3000`/`:3001` directly):
   `GET /api1/api/pdf/processing`, open a document viewer (exercises
   `GET /api1/api/pdf/documents/:id/pages/:n`), upload a small PDF (exercises the still-raster
   `POST /api2/api/pdf/documents/:id/upload` path end to end), and the "Execute OCR" rectangle
   feature (exercises `POST /api2/api/pdf/docPageRectangleOcr`).

### Rollback

Each repo change is independent and revertable on its own via git, but for a clean rollback,
revert in reverse order (web → raster → vindexrl) since `vindexrl_web` is what decides which
service each call goes to. Reverting `vindexrl_raster`'s pm2 setup means going back to a
single `pm2 start src/app.js` process — but note `src/routes/pages.js`,
`htmlDocuments.js`, and `vault.js` were deleted, not just modified, so a plain `git revert`
of that repo restores them (they weren't force-deleted outside git).
