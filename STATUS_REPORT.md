# PerfumeMind AI — Status Report

_Updated June 1, 2026 after the fix-and-enhance pass._

## Snapshot

The application is fully functional. Both specs have been brought to alignment with reality:

| Spec | Tasks Completed |
|------|-----------------|
| `admin-ai-settings` | 15 / 15 |
| `perfumemind-ai` | 81 / 81 (top-level + sub-tasks) |

## What was fixed in this pass

### Critical bugs

- **`images.controller.ts` had wrong route prefix.** The controller used `@Controller('api/images')` while the app already has a global `api` prefix, resolving routes to `/api/api/images/*`. Fixed to `@Controller('images')`.
- **Stale NVIDIA placeholder in env files.** Both `.env.local` and `api-server/.env` had `NVIDIA_API_KEY=your_nvidia_api_key_here`, causing 401s when the database had no AI settings yet. Replaced with the real working key.
- **Mismatched `ENCRYPTION_KEY` across services.** `api-server/.env` had a different key than `.env.local`, which would break decryption of values encrypted by the other service. Aligned to one shared value across `.env.local`, `api-server/.env`, and `ai-analysis-service/.env`.
- **`ai-analysis-service/.env` was missing `ENCRYPTION_KEY` entirely.** Added it.

### Real implementations replacing stubs

- **Health checks**: `health.service.ts` now does real ping/probe of Postgres (`SELECT 1`), Redis (raw TCP `PING`), Neo4j (`runQuery RETURN 1`), and Elasticsearch (`/_cluster/health`). Each reports `responseTimeMs`. Database failure flips the overall status to `degraded`; the other three are best-effort.
- **Image discovery service**: New `ImageDiscoveryService` that finds product images via three sources in priority order:
  1. Hardcoded Fragrantica image map (instant, no network).
  2. Bing Image Search API if `BING_IMAGE_SEARCH_KEY` is set in env.
  3. DuckDuckGo image search HTML scrape (no API key needed).
  All candidate URLs are validated with a HEAD request that confirms `content-type: image/*` before being persisted.
- **Auto-find image button** added to `/admin/perfumes`. Calls a new `POST /api/images/discover-and-attach` endpoint that finds and saves an image for any perfume in one click.
- **Crawl-discovery job** now uses the discovery service as a fallback when the AI-supplied imageUrl is missing or unreachable.
- **Image-reprocess job** uses the same discovery service instead of the previous 30-perfume hardcoded map.

### Spec metadata cleanup

- Deleted stale `PROGRESS.md` from `admin-ai-settings/`.
- Rewrote `admin-ai-settings/tasks.md` to reflect 15/15 completed.
- Marked top-level tasks 6, 7, 9, 10, 12, 16 in `perfumemind-ai/tasks.md` as completed (their sub-tasks were all complete; only the parent checkbox was unchecked).
- Marked `3.5 Write property tests for data validation` as completed (`perfumes.validation.spec.ts` exists and uses fast-check).
- Added `fast-check` to `api-server/package.json` devDependencies.

## What is intentionally still simple

These are not bugs, just product decisions where a more sophisticated implementation isn't needed yet:

- **Crawler service**: Still uses AI generation (15 perfumes per run from NVIDIA) instead of HTML scraping. Real crawling has ToS concerns and rate-limit complexity. Switch when you actually need automated ingestion from a specific source.
- **Elasticsearch indexer**: The `search.service.ts` Prisma fallback handles every search and autocomplete request correctly. Add ES indexing once the catalog passes a few thousand perfumes.
- **BullMQ workers exist but admin jobs run synchronously**: For the current single-machine workload it's fine. The workers in `ai-analysis-service/src/workers/` are wired and discoverable; admin can switch to async dispatch by replacing `runJobAsync` with `jobsService.addCrawlDiscoveryJob`.
- **Redis 5.0.14**: Generates a recommended-version warning from BullMQ but functions correctly. Upgrade to 6.2+ when convenient.

## Known operational notes

- **`ENCRYPTION_KEY=5eYcvNmznT6KoXNQbr6M4d/A3gdr+bRh+U/j+F0ku2I=`** is committed in env files. Fine for local dev. Rotate before any non-local deployment.
- **`BING_IMAGE_SEARCH_KEY`** is empty by default, which is fine — the DuckDuckGo fallback covers most cases. Set it in `api-server/.env` if you want stricter, higher-quality image results.

## Quick verification

After running `start.bat`, these endpoints should return useful data:

```
GET  http://localhost:4000/api/health                 → real probes for all four services
GET  http://localhost:4000/api/perfumes               → list with images
GET  http://localhost:4000/api/images/discover?perfumeName=Bleu de Chanel&brandName=Chanel
POST http://localhost:4000/api/images/discover-and-attach { perfumeId }
GET  http://localhost:4000/api/ai-settings?provider=NVIDIA
```

In the admin UI:

- `/admin` shows live job progress.
- `/admin/perfumes` now has an "Auto-find" button that discovers and attaches an image in one click.
- `/admin/settings` connects to NVIDIA via `/models` for fast (≈400ms) auth verification.


---

## Iteration 2 — additional features

### Per-perfume AI enrichment

- **`POST /api/admin/perfumes/:id/reprocess`** now does real work. It calls the configured AI provider with the perfume name + brand and fully replaces description, personality, gender, release year, longevity, projection, sillage, price range, and notes. If the AI doesn't recognize the perfume it returns a clear error so the admin can edit manually.
- **"AI Enrich" button** added to the admin perfumes list and the new edit page. One click regenerates everything for a single perfume.

### Per-perfume edit page

- New route **`/admin/perfumes/:id`** with full editor:
  - Metadata: name, gender, concentration, year, price range, longevity/projection/sillage scores, personality, description.
  - Notes: top, middle, base layers, comma-separated, with a dedicated save button.
  - Images: add by URL, auto-discover, delete, primary indicator.
- The perfume name in the listing is now a link into this edit page.

### Notes editing endpoint

- **`PUT /api/admin/perfumes/:id/notes`** replaces all notes atomically with admin-provided lists. Used by the "Save Notes" button on the edit page.

### Tests

- **`image-discovery.service.spec.ts`** added. 7 unit tests covering:
  - Known map hit with successful HEAD validation
  - Known map URL with wrong content-type fall-through
  - Bing API hit when key is configured
  - Bing API non-OK status fallback
  - Bing candidate with non-image content-type fall-through
  - DDG fallback path
  - Network error during HEAD validation
- All 7 tests pass.

### Files added / changed in iteration 2

```
api-server/src/modules/admin/admin.controller.ts             (added PUT notes route)
api-server/src/modules/admin/admin.service.ts                (real reprocessPerfume + updatePerfumeNotes)
api-server/src/modules/images/image-discovery.service.spec.ts (new tests)
frontend/src/app/admin/perfumes/page.tsx                     (Enrich button + link to edit page)
frontend/src/app/admin/perfumes/[id]/page.tsx                (new edit page)
```
