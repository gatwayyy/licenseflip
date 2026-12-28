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

  if (recent.length === 0) {
    lines.push(
      "## All Quiet This Week",
      "",
      "Zero verified license flips or archive events were detected in the past 7 days across our watchlist.",
      "",
      "### Featured Historical Shift to Remember",
      ""
    );
    const featured = events.find((e) => e.risk_level === "high") || events[0];
    if (featured) {
      lines.push(
        `- **${featured.repo}** (\`${featured.old_spdx}\` → \`${featured.new_spdx}\`): ${featured.summary_en} ([source](${featured.evidence?.source_url || featured.evidence?.commit_url}))`
      );
    }
  } else {
    lines.push(`## ${recent.length} Verified Change(s) Detected`, "");
    for (const evt of recent) {
      const link = evt.evidence?.commit_url || evt.evidence?.source_url;
      const transition =
        evt.event_type === "repo_archived"
          ? `status: archived (SPDX: \`${evt.new_spdx}\`)`
          : `\`${evt.old_spdx}\` → \`${evt.new_spdx}\``;
      lines.push(
        `- **[${evt.risk_level.toUpperCase()}] ${evt.repo}** — ${evt.event_type} (${transition})`,
        `  - ${evt.summary_en}`,
        `  - Evidence: ${link}`
      );
      if (evt.alternatives?.length) {
        lines.push(`  - OSI alternatives: ${evt.alternatives.join(", ")}`);
      }
      lines.push("");
    }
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
