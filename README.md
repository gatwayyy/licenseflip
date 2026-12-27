# LicenseFlip

Git-verified tracker for open-source license changes, source-available shifts, and maintenance risks — built with **zero npm runtime dependencies** so the supply chain stays minimal and easy to audit.

## Architecture (3-Layer Isolation)

1. **Reader (`scripts/01_fetch.mjs`)** — Uses the official GitHub REST API (read-only token optional via `GITHUB_TOKEN`) to fetch SPDX metadata, `LICENSE` blob SHA, archive status, stars, and last push date into `data/snapshots/latest.json`.
2. **Validator (`scripts/02_diff_verify.mjs`)** — Pure deterministic code compares the previous snapshot with `latest.json`. Zero LLM calls when nothing changed. Includes a **circuit breaker** (`MAX_DAILY_LICENSE_CHANGES = 10`) to halt auto-merges on anomalous bulk diffs.
3. **Summarizer (`scripts/03_summarize.mjs`)** — Optional bounded LLM summary **only** for newly verified diff records. Disabled safely when `OPENAI_API_KEY` is unset (falls back to deterministic factual template).
4. **Digest Generator (`scripts/04_build_digest.mjs`)** — Produces weekly newsletter Markdown and social summary drafts inside `reports/`.
5. **Static Site Generator (`scripts/05_build_site.mjs`)** — Builds `dist/` with:
   - `/` — Live License Radar (instant search & filter)
   - `/history/` — Verified historical relicensing timeline
   - `/scan/` — Free 100% browser-side `package.json` / `docker-compose.yml` scanner (nothing uploaded)
   - `/repo/<owner>/<name>/` — High-density repository risk profile pages
   - `/sponsor/` — Transparent sponsorship page
   - `sitemap.xml`, `feed.xml`, `robots.txt`

## Quick Start

```bash
# 1. Build the static site from current seed data (offline, <1s)
npm run build

# 2. Fetch live GitHub metadata (set GITHUB_TOKEN for 5,000 req/hr limit)
GITHUB_TOKEN=ghp_xxx npm run fetch

# 3. Run deterministic diff & verification (circuit breaker enabled)
npm run diff

# 4. Generate weekly digest draft
npm run digest

# 5. Preview dist/ locally
npx --yes serve dist
```

## Autonomy Ladder

- **L1 (Default — `.github/workflows/daily-scan.yml`)**: Opens a Pull Request for human review (2-min check on evidence links).
- **L2 (Optional)**: After 14 clean days, enable auto-merge **only** for PRs touching `data/**` with passing validation checks. Code, UI, workflows, billing, and external posts always stay human-approved.
