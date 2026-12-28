// [Layer 2: Validator] Pure deterministic diff engine + Circuit Breaker.
// Compares data/snapshots/previous.json vs latest.json. Zero LLM calls.

import fs from "node:fs";
import path from "node:path";
import { computeLicenseTransitionRisk, daysSince } from "./lib/risk.mjs";
import { validateEventRecord } from "./lib/validate.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const SNAPSHOTS_DIR = path.join(ROOT, "data", "snapshots");
const LATEST_PATH = path.join(SNAPSHOTS_DIR, "latest.json");
const PREVIOUS_PATH = path.join(SNAPSHOTS_DIR, "previous.json");
const DIFF_REPORT_PATH = path.join(SNAPSHOTS_DIR, "diff_report.json");
const EVENTS_PATH = path.join(ROOT, "data", "events.json");
const ALTS_PATH = path.join(ROOT, "data", "alternatives.json");

// Circuit Breaker: halt auto-merge if too many repos flip licenses in one run.
const MAX_DAILY_LICENSE_CHANGES = 10;

function readJson(p, fallback) {
  if (!fs.existsSync(p)) return fallback;
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

function slugRepo(repo) {
  return repo.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function makeRepoEvidence(curr) {
  return {
    source_url: curr.html_url || `https://github.com/${curr.repo}`,
    detected_at: curr.fetched_at
  };
}

function makeEvidence(curr) {
  const commitUrl = curr.latest_license_commit_url;
  const commitSha = curr.latest_license_commit_sha;
  if (commitUrl && commitSha) {
    return {
      commit_sha: commitSha,
      commit_url: commitUrl,
      license_file_path: curr.license_file_path || "LICENSE",
      detected_at: curr.fetched_at
    };
  }
  return {
    source_url: curr.html_url || `https://github.com/${curr.repo}`,
    license_file_path: curr.license_file_path || null,
    detected_at: curr.fetched_at
  };
}

function main() {
  const latest = readJson(LATEST_PATH, null);
  if (!latest || !latest.repos) {
    console.log("[02_diff] No latest.json snapshot yet. Run `npm run fetch` first.");
    return;
  }

  const previous = readJson(PREVIOUS_PATH, { repos: {} });
  const events = readJson(EVENTS_PATH, []);
  const alternatives = readJson(ALTS_PATH, {});
  const existingIds = new Set(events.map((e) => e.event_id));

  const today = new Date().toISOString().slice(0, 10);
  const candidateEvents = [];
  let licenseFlipCount = 0;

  for (const [repoKey, curr] of Object.entries(latest.repos)) {
    const prev = previous.repos?.[repoKey];
    const altRepos = (alternatives[repoKey] || []).map((a) => a.repo);

    if (!prev) {
      // First snapshot baseline — check staleness/archive only.
      if (curr.archived) {
        candidateEvents.push({
          event_id: `${today}-${slugRepo(repoKey)}-archived`,
          repo: repoKey,
          event_type: "repo_archived",
          old_spdx: curr.spdx_id,
          new_spdx: curr.spdx_id,
          risk_level: "high",
          risk_reason: "archived",
          summary_en: `${curr.display_name || repoKey} is marked archived (read-only) on GitHub.`,
          alternatives: altRepos,
          verified: true,
          origin: "live_github_api",
          evidence: makeRepoEvidence(curr)
        });
      }
      continue;
    }

    // 1. SPDX change
    if (prev.spdx_id !== curr.spdx_id) {
      licenseFlipCount += 1;
      const risk = computeLicenseTransitionRisk(prev.spdx_id, curr.spdx_id);
      candidateEvents.push({
        event_id: `${today}-${slugRepo(repoKey)}-spdx-${slugRepo(curr.spdx_id)}`,
        repo: repoKey,
        event_type: "license_change",
        old_spdx: prev.spdx_id,
        new_spdx: curr.spdx_id,
        risk_level: risk.risk_level,
        risk_reason: risk.risk_reason,
        summary_en: `${curr.display_name || repoKey} license metadata changed from ${prev.spdx_id} to ${curr.spdx_id}. Review the linked commit before upgrading.`,
        alternatives: altRepos,
        verified: false,
        needs_summary: true,
        origin: "live_github_api",
        evidence: makeEvidence(curr)
      });
    } else if (
      prev.license_blob_sha &&
      curr.license_blob_sha &&
      prev.license_blob_sha !== curr.license_blob_sha
    ) {
      // 2. LICENSE file blob modified even if SPDX label stayed the same
      licenseFlipCount += 1;
      candidateEvents.push({
        event_id: `${today}-${slugRepo(repoKey)}-sha-${curr.license_blob_sha.slice(0, 7)}`,
        repo: repoKey,
        event_type: "license_sha_modified",
        old_spdx: prev.spdx_id,
        new_spdx: curr.spdx_id,
        risk_level: "medium",
        risk_reason: "license_file_modified",
        summary_en: `${curr.display_name || repoKey} modified ${curr.license_file_path || "LICENSE"} while SPDX remained ${curr.spdx_id}. Verify whether terms changed or only copyright years were updated.`,
        alternatives: altRepos,
        verified: false,
        needs_summary: true,
        origin: "live_github_api",
        evidence: makeEvidence(curr)
      });
    }

    // 3. Newly archived
    if (!prev.archived && curr.archived) {
      candidateEvents.push({
        event_id: `${today}-${slugRepo(repoKey)}-archived`,
        repo: repoKey,
        event_type: "repo_archived",
        old_spdx: curr.spdx_id,
        new_spdx: curr.spdx_id,
        risk_level: "high",
        risk_reason: "archived",
        summary_en: `${curr.display_name || repoKey} was archived (read-only) on GitHub.`,
        alternatives: altRepos,
        verified: true,
        origin: "live_github_api",
        evidence: makeRepoEvidence(curr)
      });
    }

    // 4. Crossed 180-day inactivity threshold
    const staleNow = daysSince(curr.pushed_at);
    const stalePrev = daysSince(prev.pushed_at);
    if (staleNow !== null && stalePrev !== null && stalePrev < 180 && staleNow >= 180) {
      candidateEvents.push({
        event_id: `${today}-${slugRepo(repoKey)}-stale-180d`,
        repo: repoKey,
        event_type: "stale_180d",
        old_spdx: curr.spdx_id,
        new_spdx: curr.spdx_id,
        risk_level: "low",
        risk_reason: "inactive_180_days",
        summary_en: `${curr.display_name || repoKey} has not pushed commits in ${staleNow} days.`,
        alternatives: altRepos,
        verified: true,
        origin: "live_github_api",
        evidence: makeRepoEvidence(curr)
      });
    }
  }

  const circuitBreakerTripped = licenseFlipCount > MAX_DAILY_LICENSE_CHANGES;
  const accepted = [];
  const rejected = [];

  for (const evt of candidateEvents) {
    if (existingIds.has(evt.event_id)) continue;
    const errs = validateEventRecord(evt);
    if (errs.length > 0) {
      rejected.push({ event_id: evt.event_id, errors: errs });
    } else {
      accepted.push(evt);
    }
  }

  const report = {
    checked_at: new Date().toISOString(),
    repos_compared: Object.keys(latest.repos).length,
    license_flip_count: licenseFlipCount,
    circuit_breaker_tripped: circuitBreakerTripped,
    accepted_count: accepted.length,
    rejected_count: rejected.length,
    rejected
  };
  fs.writeFileSync(DIFF_REPORT_PATH, JSON.stringify(report, null, 2) + "\n", "utf8");

  if (circuitBreakerTripped) {
    console.error(`[02_diff] CIRCUIT BREAKER TRIPPED: ${licenseFlipCount} license changes (> ${MAX_DAILY_LICENSE_CHANGES}). Halting events.json update!`);
    process.exit(2);
  }

  if (accepted.length > 0) {
    const merged = [...accepted, ...events];
    fs.writeFileSync(EVENTS_PATH, JSON.stringify(merged, null, 2) + "\n", "utf8");
    console.log(`[02_diff] Appended ${accepted.length} validated event(s) to data/events.json.`);
  } else {
    console.log(`[02_diff] Zero new verified changes. (0 LLM calls needed today.)`);
  }

  if (rejected.length > 0) {
    console.warn(`[02_diff] Rejected ${rejected.length} event(s) failing strict evidence validation:`);
    for (const r of rejected) {
      console.warn(`  - ${r.event_id}: ${r.errors.join("; ")}`);
    }
  }
}

main();
