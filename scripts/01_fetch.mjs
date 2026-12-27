// [Layer 1: Reader] Read-only GitHub REST API fetcher.
// Uses zero external packages. Safe to run with or without GITHUB_TOKEN.

import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const WATCHLIST_PATH = path.join(ROOT, "data", "watchlist.json");
const SNAPSHOTS_DIR = path.join(ROOT, "data", "snapshots");
const LATEST_PATH = path.join(SNAPSHOTS_DIR, "latest.json");
const PREVIOUS_PATH = path.join(SNAPSHOTS_DIR, "previous.json");

const TOKEN = process.env.GITHUB_TOKEN || "";
const LIMIT_ARG = process.argv.find((a) => a.startsWith("--limit="));
const LIMIT = LIMIT_ARG ? Math.max(1, parseInt(LIMIT_ARG.split("=")[1], 10)) : Infinity;
const DRY_RUN = process.argv.includes("--dry-run");

function buildHeaders() {
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "LicenseFlip-Bot/0.1 (+https://github.com)",
    "X-GitHub-Api-Version": "2022-11-28"
  };
  if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;
  return headers;
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: buildHeaders() });
  const remaining = res.headers.get("x-ratelimit-remaining");
  if (res.status === 403 && remaining === "0") {
    const resetAt = res.headers.get("x-ratelimit-reset");
    throw new Error(`GitHub API rate limit exhausted (resets at ${resetAt}). Set GITHUB_TOKEN to raise limit to 5000/hr.`);
  }
  if (res.status === 404) return { __notFound: true };
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status} for ${url}`);
  }
  return res.json();
}

async function fetchRepoSnapshot(entry) {
  const repoPath = entry.repo;
  const repoData = await fetchJson(`https://api.github.com/repos/${repoPath}`);
  if (repoData.__notFound) {
    return { repo: repoPath, error: "not_found", fetched_at: new Date().toISOString() };
  }

  let licenseSha = null;
  let licensePath = null;
  let latestLicenseCommitSha = null;
  let latestLicenseCommitUrl = null;
  let latestLicenseCommitDate = null;

  const licMeta = await fetchJson(`https://api.github.com/repos/${repoPath}/license`);
  if (!licMeta.__notFound) {
    licenseSha = licMeta.sha || null;
    licensePath = licMeta.path || "LICENSE";
    const commits = await fetchJson(
      `https://api.github.com/repos/${repoPath}/commits?path=${encodeURIComponent(licensePath)}&per_page=1`
    );
    if (Array.isArray(commits) && commits.length > 0) {
      latestLicenseCommitSha = commits[0].sha || null;
      latestLicenseCommitUrl = commits[0].html_url || null;
      latestLicenseCommitDate = commits[0].commit?.committer?.date || null;
    }
  }

  return {
    repo: repoData.full_name || repoPath,
    display_name: entry.display_name,
    category: entry.category,
    spdx_id: repoData.license?.spdx_id || "NONE",
    license_name: repoData.license?.name || null,
    license_file_path: licensePath,
    license_blob_sha: licenseSha,
    latest_license_commit_sha: latestLicenseCommitSha,
    latest_license_commit_url: latestLicenseCommitUrl,
    latest_license_commit_date: latestLicenseCommitDate,
    archived: Boolean(repoData.archived),
    stars: repoData.stargazers_count ?? 0,
    open_issues: repoData.open_issues_count ?? 0,
    pushed_at: repoData.pushed_at || null,
    default_branch: repoData.default_branch || "main",
    html_url: repoData.html_url || `https://github.com/${repoPath}`,
    fetched_at: new Date().toISOString()
  };
}

async function main() {
  const watchlist = JSON.parse(fs.readFileSync(WATCHLIST_PATH, "utf8")).slice(0, LIMIT);
  fs.mkdirSync(SNAPSHOTS_DIR, { recursive: true });

  console.log(`[01_fetch] Fetching ${watchlist.length} repositories (auth: ${TOKEN ? "token" : "anonymous"}, dry_run: ${DRY_RUN})`);
  const repos = {};
  const errors = [];

  for (const entry of watchlist) {
    try {
      const snap = await fetchRepoSnapshot(entry);
      if (snap.error) {
        errors.push(snap);
        console.warn(`  ! ${entry.repo}: ${snap.error}`);
      } else {
        repos[entry.repo] = snap;
        console.log(`  ✓ ${entry.repo} -> ${snap.spdx_id} (archived: ${snap.archived}, stars: ${snap.stars})`);
      }
    } catch (err) {
      errors.push({ repo: entry.repo, error: String(err.message) });
      console.error(`  ✗ ${entry.repo}: ${err.message}`);
      if (String(err.message).includes("rate limit")) break;
    }
    // Gentle pacing to avoid secondary rate limits.
    await new Promise((r) => setTimeout(r, TOKEN ? 100 : 350));
  }

  const payload = {
    generated_at: new Date().toISOString(),
    total_tracked: watchlist.length,
    total_fetched: Object.keys(repos).length,
    error_count: errors.length,
    errors,
    repos
  };

  if (DRY_RUN) {
    console.log(`[01_fetch] Dry run complete. Fetched ${payload.total_fetched}/${payload.total_tracked} repos.`);
    return;
  }

  if (fs.existsSync(LATEST_PATH)) {
    fs.copyFileSync(LATEST_PATH, PREVIOUS_PATH);
  }
  fs.writeFileSync(LATEST_PATH, JSON.stringify(payload, null, 2) + "\n", "utf8");
  console.log(`[01_fetch] Saved snapshot to data/snapshots/latest.json (${payload.total_fetched} repos, ${payload.error_count} errors).`);
}

main().catch((err) => {
  console.error("[01_fetch] Fatal:", err);
  process.exit(1);
});
