// Generates a ready-to-review weekly newsletter + community summary draft in reports/.

import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const EVENTS_PATH = path.join(ROOT, "data", "events.json");
const WATCHLIST_PATH = path.join(ROOT, "data", "watchlist.json");
const REPORTS_DIR = path.join(ROOT, "reports");

function main() {
  fs.mkdirSync(REPORTS_DIR, { recursive: true });
  const events = JSON.parse(fs.readFileSync(EVENTS_PATH, "utf8"));
  const watchlist = JSON.parse(fs.readFileSync(WATCHLIST_PATH, "utf8"));

  const now = Date.now();
  const sevenDaysAgo = now - 7 * 86400000;
  const recent = events.filter((e) => {
    if (e.origin === "historical_seed") return false;
    const t = Date.parse(e.evidence?.detected_at || "");
    return !Number.isNaN(t) && t >= sevenDaysAgo;
  });

  const dateTag = new Date().toISOString().slice(0, 10);
  const outPath = path.join(REPORTS_DIR, `weekly-digest-${dateTag}.md`);

  const lines = [
    `# LicenseFlip Weekly Digest — ${dateTag}`,
    "",
    `Tracking **${watchlist.length}** open-source infrastructure, database, DevTools, AI, and self-hosted repositories via the GitHub API.`,
    ""
  ];

  const isArchiveNotice = (e) => e.event_type === "repo_archived" || e.event_type === "stale_180d";
  const recentLicense = recent.filter((e) => !isArchiveNotice(e));
  const recentNotices = recent.filter((e) => isArchiveNotice(e));
  const classic = events.filter((e) => e.origin === "historical_seed" && e.event_type === "license_change");

  const pushEvent = (evt, kind) => {
    const link = evt.evidence?.commit_url || evt.evidence?.source_url;
    const transition =
      evt.event_type === "repo_archived"
        ? `status: archived (SPDX: \`${evt.new_spdx}\`)`
        : evt.event_type === "stale_180d"
          ? `status: inactive 180d+ (SPDX: \`${evt.new_spdx}\`)`
          : `\`${evt.old_spdx}\` → \`${evt.new_spdx}\``;
    lines.push(
      `- **${kind} · [${evt.risk_level.toUpperCase()}] ${evt.repo}** — ${evt.event_type} (${transition})`,
      `  - ${evt.summary_en}`,
      `  - Evidence: ${link}`
    );
    if (evt.alternatives?.length) {
      lines.push(`  - OSI alternatives: ${evt.alternatives.join(", ")}`);
    }
    lines.push("");
  };

  lines.push(`## License Changes This Week (${recentLicense.length})`, "");
  if (recentLicense.length === 0) {
    lines.push("No verified license flips were detected in the past 7 days across our watchlist.", "");
  } else {
    for (const evt of recentLicense) pushEvent(evt, "License change");
  }

  lines.push(`## Archive & Maintenance Notices This Week (${recentNotices.length})`, "");
  if (recentNotices.length === 0) {
    lines.push("No archive or inactivity notices were detected in the past 7 days.", "");
  } else {
    lines.push(
      "These are archive or inactivity observations from the GitHub API sync. They are not license changes; the SPDX shown is the license the repository still carries.",
      ""
    );
    for (const evt of recentNotices) {
      pushEvent(evt, evt.event_type === "stale_180d" ? "Inactivity notice" : "Archive notice");
    }
  }

  if (recentLicense.length === 0 && classic.length > 0) {
    lines.push(
      `## Classic Relicensing to Remember (${classic.length} historical records, not this week's detections)`,
      ""
    );
    for (const evt of classic) {
      const link = evt.evidence?.commit_url || evt.evidence?.source_url;
      const date = evt.evidence?.event_date || "";
      lines.push(
        `- **${evt.repo}**${date ? ` (${date})` : ""} (\`${evt.old_spdx}\` → \`${evt.new_spdx}\`): ${evt.summary_en} ([source](${link}))`
      );
    }
    lines.push("");
  }

  lines.push(
    "",
    "---",
    "",
    "Need to check your own stack? Paste `package.json` or `docker-compose.yml` into the free browser-only scanner (nothing is uploaded)."
  );

  fs.writeFileSync(outPath, lines.join("\n") + "\n", "utf8");
  console.log(`[04_digest] Wrote draft to ${path.relative(ROOT, outPath)}`);
}

main();
