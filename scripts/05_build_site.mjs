// Zero-dependency static site generator for LicenseFlip -> dist/
// Generates: /, /history/, /scan/, /sponsor/, /repo/<owner>/<name>/, /badge/<owner>/<name>.svg, sitemap.xml, feed.xml, robots.txt

import fs from "node:fs";
import path from "node:path";
import { classifySpdx, computeHealthScore, daysSince } from "./lib/risk.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const DIST = path.join(ROOT, "dist");
const SITE_URL = (process.env.SITE_URL || "https://licenseflip.dev").replace(/\/$/, "");
const RAW_BASE = (process.env.BASE_PATH || "").trim();
const BASE_PATH = RAW_BASE && RAW_BASE !== "/" ? `/${RAW_BASE.replace(/^\/+|\/+$/g, "")}` : "";
const SPONSOR_EMAIL = (process.env.SPONSOR_EMAIL || "xuanhengtang@muse.ai").trim();
const RAW_PAY_URL = (process.env.SPONSOR_PAY_URL || "https://buy.stripe.com/fZu4gzeZXa5U2ct6Iq0oM00").trim();
const SPONSOR_PAY_URL = /^https:\/\//i.test(RAW_PAY_URL) ? RAW_PAY_URL : "";
const SUBSCRIBE_ACTION = (process.env.SUBSCRIBE_ACTION || "").trim(); // e.g. Beehiiv/Buttondown form URL
const SPONSOR_BANNER_TEXT = (process.env.SPONSOR_BANNER_TEXT || "").trim();
const RAW_BANNER_URL = (process.env.SPONSOR_BANNER_URL || "").trim();
const SPONSOR_BANNER_URL = /^https:\/\//i.test(RAW_BANNER_URL) ? RAW_BANNER_URL : "";

function urlPath(p) {
  const normalized = p.startsWith("/") ? p : `/${p}`;
  return `${BASE_PATH}${normalized}`;
}

function readJson(p, fallback) {
  if (!fs.existsSync(p)) return fallback;
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

function esc(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function writeOut(relPath, content) {
  const full = path.join(DIST, relPath);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, "utf8");
}

function badgeClass(risk) {
  if (risk === "high" || risk === "restrictive") return "badge-high";
  if (risk === "medium" || risk === "copyleft" || risk === "unknown") return "badge-med";
  if (risk === "low") return "badge-low";
  return "badge-ok";
}

function statusLabel(spdx, archived) {
  if (archived) return { text: "Archived", cls: "badge-high" };
  if (!spdx) return { text: "Pending Sync", cls: "badge-info" };
  const c = classifySpdx(spdx);
  if (c === "permissive") return { text: "OSI Permissive", cls: "badge-ok" };
  if (c === "copyleft") return { text: "OSI Copyleft", cls: "badge-med" };
  if (c === "restrictive") return { text: "Restrictive / Non-OSI", cls: "badge-high" };
  return { text: "Review Required", cls: "badge-low" };
}

function makeSvgBadge(label, status, colorHex) {
  const leftW = 84;
  const rightW = Math.max(76, status.length * 7 + 16);
  const totalW = leftW + rightW;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="20" role="img" aria-label="${esc(label)}: ${esc(status)}">
  <rect width="${leftW}" height="20" rx="3" fill="#18181b"/>
  <rect x="${leftW}" width="${rightW}" height="20" rx="3" fill="${colorHex}"/>
  <rect x="${leftW}" width="4" height="20" fill="${colorHex}"/>
  <g fill="#fff" text-anchor="middle" font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="11">
    <text x="${leftW / 2}" y="14">${esc(label)}</text>
    <text x="${leftW + rightW / 2}" y="14">${esc(status)}</text>
  </g>
</svg>`;
}

const CSS = `:root {
  --bg: #f7f7f5;
  --panel: #ffffff;
  --panel-2: #f1f2f3;
  --side: #f0f1f2;
  --border: #dcdfe3;
  --border-strong: #c5cad1;
  --text: #1f2328;
  --muted: #555d66;
  --navy: #1d3b5c;
  --navy-2: #274a72;
  --accent: #1d3b5c;
  --accent-blue: #1f5c99;
  --rule: #c8443c;
  --high: #b23a3a;
  --med: #9a6a00;
  --low: #2f6fa8;
}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; background: var(--bg); color: var(--text); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, "Helvetica Neue", Arial, sans-serif; line-height: 1.6; color-scheme: light; }
a { color: var(--accent-blue); text-decoration: underline; text-decoration-color: rgba(31,92,153,.35); text-underline-offset: 2px; }
a:hover { text-decoration-color: currentColor; }
code, pre, .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
.wrap { max-width: 1180px; margin: 0 auto; padding: 0 28px; }
header.nav { background: var(--navy); border-bottom: 3px solid var(--rule); position: sticky; top: 0; z-index: 20; }
.nav-inner { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 58px; flex-wrap: wrap; }
.brand { font-weight: 700; font-size: 1.15rem; color: #ffffff; display: inline-flex; align-items: center; gap: 9px; letter-spacing: -0.01em; text-decoration: none; }
.brand:hover { color: #ffffff; text-decoration: none; }
.brand-dot { width: 10px; height: 10px; border-radius: 50%; background: #8fc1e8; display: inline-block; }
.nav-links { display: flex; gap: 22px; align-items: center; font-size: .94rem; }
.nav-links a { color: #dbe4ee; text-decoration: none; padding: 4px 0; border-bottom: 2px solid transparent; }
.nav-links a.active, .nav-links a:hover { color: #ffffff; text-decoration: none; border-bottom-color: #ffffff; }
.sponsor-strip { background: #ffffff; border-bottom: 1px solid var(--border); font-size: .84rem; color: var(--muted); text-align: center; padding: 7px 14px; }
.sponsor-strip a { color: var(--navy); font-weight: 600; }
.hero { padding: 44px 0 18px; }
.hero h1, .section-head h2, .section > h2, .chart-card h3, .card h3, .filter-panel h3 { font-family: "Noto Serif", "Liberation Serif", Georgia, "Times New Roman", serif; }
.hero h1 { font-size: clamp(1.8rem, 3.6vw, 2.5rem); line-height: 1.2; margin: 0 0 10px; letter-spacing: -0.01em; font-weight: 600; color: #1a1d21; }
.hero p.lead { color: #454c54; font-size: 1.05rem; max-width: 780px; margin: 0 0 22px; }
.hero-actions { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 24px; }
.btn { display: inline-flex; align-items: center; gap: 6px; padding: 9px 15px; border-radius: 3px; border: 1px solid var(--border-strong); background: #ffffff; color: var(--navy); font-weight: 600; font-size: .9rem; cursor: pointer; text-decoration: none; }
.btn:hover { background: var(--panel-2); text-decoration: none; border-color: var(--navy); }
.btn-primary { background: var(--navy); color: #ffffff; border-color: var(--navy); }
.btn-primary:hover { background: var(--navy-2); border-color: var(--navy-2); color: #ffffff; }
.stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 14px; margin: 18px 0 26px; }
.stat { background: var(--panel); border: 1px solid var(--border); border-top: 3px solid var(--navy); border-radius: 2px; padding: 14px 16px; }
.stat .k { color: var(--muted); font-size: .76rem; text-transform: uppercase; letter-spacing: .06em; font-weight: 600; }
.stat .v { font-size: 1.55rem; font-weight: 700; margin-top: 4px; color: #1a1d21; }
.section { margin: 40px 0; }
.section-head { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; margin-bottom: 12px; flex-wrap: wrap; border-bottom: 1px solid var(--border); padding-bottom: 8px; }
.section-head h2, .section > h2 { margin: 0; font-size: 1.4rem; font-weight: 600; color: #1a1d21; }
.card { background: var(--panel); border: 1px solid var(--border); border-radius: 3px; padding: 18px 20px; margin-bottom: 12px; }
.card h3 { font-weight: 600; }
.filters { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 16px; }
input[type="search"], input[type="email"], select, textarea {
  background: #ffffff; color: var(--text); border: 1px solid var(--border-strong); border-radius: 3px; padding: 9px 12px; font-size: .92rem; font-family: inherit;
}
input[type="search"]:focus, input[type="email"]:focus, select:focus, textarea:focus { outline: 2px solid #8fb4d8; outline-offset: 1px; border-color: var(--navy); }
input[type="search"] { flex: 1; min-width: 220px; }
textarea { width: 100%; min-height: 220px; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .85rem; background: #fcfcfb; }
.table-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: 3px; background: var(--panel); }
table { width: 100%; border-collapse: collapse; font-size: .9rem; }
th, td { text-align: left; padding: 10px 14px; border-bottom: 1px solid #e6e8eb; vertical-align: top; }
th { color: #2b3138; font-weight: 600; font-size: .76rem; text-transform: uppercase; letter-spacing: .05em; background: var(--panel-2); border-bottom: 1px solid var(--border-strong); }
tbody tr:nth-child(even) td { background: #fafaf8; }
tr:last-child td { border-bottom: none; }
tr:hover td { background: #eef3f8; }
td a { font-weight: 500; }
.badge { display: inline-block; padding: 1px 8px; border-radius: 3px; font-size: .74rem; font-weight: 600; white-space: nowrap; }
.badge-high { background: #fbeaea; color: #9b2c2c; border: 1px solid #efc5c5; }
.badge-med { background: #fdf4df; color: #7a5200; border: 1px solid #ecd9a6; }
.badge-low { background: #e8f1f9; color: #1f5585; border: 1px solid #c3d8ea; }
.badge-ok { background: #e6f4ea; color: #1d6b36; border: 1px solid #b9dfc4; }
.badge-info { background: #f1f2f3; color: #4a5159; border: 1px solid var(--border); }
.muted { color: var(--muted); }
.small { font-size: .82rem; }
.event-meta { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 6px; font-size: .84rem; }
.subscribe-box { background: #ffffff; border: 1px solid var(--border); border-left: 4px solid var(--navy); border-radius: 3px; padding: 18px 20px; display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.subscribe-form { display: flex; gap: 8px; flex-wrap: wrap; }
footer { border-top: 1px solid var(--border); background: #ffffff; margin-top: 64px; padding: 28px 0 40px; color: var(--muted); font-size: .84rem; }
.grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 16px; }
pre.codebox { background: #f6f7f8; border: 1px solid var(--border); border-radius: 3px; padding: 12px; overflow-x: auto; font-size: .82rem; color: #24292f; }
.charts-grid { display: grid; grid-template-columns: 1fr 1.15fr; gap: 18px; margin: 18px 0 8px; }
@media (max-width: 820px) { .charts-grid { grid-template-columns: 1fr; } }
.chart-card { background: var(--panel); border: 1px solid var(--border); border-radius: 3px; padding: 20px 22px; }
.chart-card h3 { margin: 0 0 4px; font-size: 1.12rem; font-weight: 600; color: #1a1d21; }
.chart-sub { margin: 0 0 16px; font-size: .86rem; color: var(--muted); }
.donut-wrap { display: flex; align-items: center; gap: 22px; flex-wrap: wrap; justify-content: center; }
.donut-svg { width: 176px; height: 176px; flex-shrink: 0; }
.donut-legend { display: flex; flex-direction: column; gap: 6px; flex: 1; min-width: 170px; }
.legend-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: .86rem; padding: 3px 0; border-bottom: 1px solid #eef0f2; }
.legend-left { display: flex; align-items: center; gap: 8px; }
.legend-dot { width: 11px; height: 11px; border-radius: 2px; flex-shrink: 0; }
.hbar-list { display: flex; flex-direction: column; gap: 10px; }
.hbar-row { display: grid; grid-template-columns: 92px 1fr 94px; align-items: center; gap: 10px; font-size: .84rem; }
.hbar-track { height: 12px; background: #eceef0; border-radius: 1px; overflow: hidden; }
.hbar-fill { height: 100%; border-radius: 1px; background: #4c78a8; }
.hbar-val { text-align: right; color: #3d444c; font-size: .79rem; white-space: nowrap; }
.color-key { display: flex; gap: 12px; flex-wrap: wrap; margin: 12px 0 6px; padding: 8px 0; border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); font-size: .8rem; color: var(--muted); align-items: center; }
.key-item { display: inline-flex; align-items: center; gap: 6px; }
.health-cell { display: flex; align-items: center; gap: 8px; }
.health-bar { width: 58px; height: 7px; border-radius: 1px; background: #e6e8eb; overflow: hidden; flex-shrink: 0; }
.health-fill { height: 100%; border-radius: 1px; }
.flow-chip { display: inline-flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: .76rem; }
.spdx-pill { display: inline-block; padding: 1px 7px; border-radius: 3px; background: #f6f7f8; border: 1px solid var(--border); color: var(--text); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.spdx-pill.old { color: var(--muted); text-decoration: line-through; }
.spdx-pill.new-high { border-color: #efc5c5; color: #9b2c2c; background: #fbeaea; }
.spdx-pill.new-med { border-color: #ecd9a6; color: #7a5200; background: #fdf4df; }
.spdx-pill.new-ok { border-color: #b9dfc4; color: #1d6b36; background: #e6f4ea; }
.scan-summary { margin-bottom: 16px; background: var(--panel); border: 1px solid var(--border); border-radius: 3px; padding: 16px 18px; }
.stacked-bar { display: flex; height: 16px; border-radius: 1px; overflow: hidden; background: #eceef0; margin: 10px 0 12px; }
.scan-tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 8px; }
.scan-tile { background: #fafaf8; border: 1px solid var(--border); border-radius: 2px; padding: 8px 10px; }
.scan-tile .sk { font-size: .74rem; color: var(--muted); }
.scan-tile .sv { font-size: 1.25rem; font-weight: 700; margin-top: 2px; }
.repo-visual-card { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
.report-main th, .report-main td { padding-left: 8px; padding-right: 8px; }
.report-split { grid-template-columns: minmax(0, 1fr) 250px; gap: 22px; }
.card, .card p, .event-meta, .spdx-pill, .source-note { overflow-wrap: anywhere; }
pre.codebox { overflow-wrap: anywhere; white-space: pre-wrap; }
.health-ring { width: 64px; height: 64px; flex-shrink: 0; }
.source-note { margin: 10px 0 0; padding-top: 8px; border-top: 1px solid var(--border); font-size: .8rem; color: var(--muted); }
.source-note strong { color: #3d444c; font-weight: 600; }
.report-split { display: grid; grid-template-columns: minmax(0, 1fr) 270px; gap: 28px; align-items: start; }
.report-main { min-width: 0; }
.filter-panel { background: var(--side); border: 1px solid var(--border); border-radius: 3px; padding: 16px 16px 6px; position: sticky; top: 78px; }
.filter-panel h3 { margin: 0 0 4px; font-size: .8rem; letter-spacing: .08em; text-transform: uppercase; color: #3d444c; font-family: inherit; font-weight: 700; }
.filter-panel .filters { flex-direction: column; gap: 10px; margin: 12px 0; }
.filter-panel input[type="search"], .filter-panel select { width: 100%; min-width: 0; }
.filter-panel label { display: block; font-size: .76rem; color: var(--muted); font-weight: 600; margin-bottom: 4px; }
@media (max-width: 960px) {
  .report-split { grid-template-columns: 1fr; gap: 14px; }
  .filter-panel { position: static; order: -1; }
}
@media (max-width: 560px) {
  .wrap { padding: 0 16px; }
  .nav-inner { padding-top: 8px; padding-bottom: 8px; }
  .nav-links { gap: 14px; font-size: .88rem; }
  .hbar-row { grid-template-columns: 76px 1fr 84px; gap: 8px; }
}
`;

function layout({ title, description, active, body, extraScript = "" }) {
  const nav = [
    { href: urlPath("/"), label: "Radar", id: "home" },
    { href: urlPath("/history/"), label: "History", id: "history" },
    { href: urlPath("/scan/"), label: "Free Scanner", id: "scan" },
    { href: urlPath("/sponsor/"), label: "Sponsor", id: "sponsor" }
  ];
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:type" content="website" />
  <meta property="og:image" content="${esc(SITE_URL)}/assets/og-card.png" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(description)}" />
  <meta name="twitter:image" content="${esc(SITE_URL)}/assets/og-card.png" />
  <link rel="alternate" type="application/rss+xml" title="LicenseFlip RSS" href="${urlPath("/feed.xml")}" />
  <link rel="stylesheet" href="${urlPath("/assets/style.css")}" />
</head>
<body>
  <header class="nav">
    <div class="wrap nav-inner">
      <a class="brand" href="${urlPath("/")}"><span class="brand-dot"></span>LicenseFlip</a>
      <nav class="nav-links">
        ${nav.map((n) => `<a href="${n.href}" class="${active === n.id ? "active" : ""}">${n.label}</a>`).join("")}
      </nav>
    </div>
  </header>
  <div class="sponsor-strip">
    ${
      SPONSOR_BANNER_TEXT && SPONSOR_BANNER_URL
        ? `${esc(SPONSOR_BANNER_TEXT)} <a href="${esc(SPONSOR_BANNER_URL)}" target="_blank" rel="sponsored noopener noreferrer">Learn more →</a>`
        : `Weekly sponsor slot open ($49/wk launch rate) — reach devs checking OSS stack risk. <a href="${urlPath("/sponsor/")}">Reserve this slot →</a>`
    }
  </div>
  <main class="wrap">
    ${body}
  </main>
  <footer>
    <div class="wrap">
      <p><strong>LicenseFlip</strong> — Source-linked open-source license change &amp; maintenance tracker. Informational data only; not legal advice.</p>
      <p class="small">Zero server uploads for the stack scanner. <a href="${urlPath("/feed.xml")}">RSS Feed</a> · <a href="${urlPath("/sitemap.xml")}">Sitemap</a> · <a href="${urlPath("/sponsor/")}">Sponsor</a></p>
    </div>
  </footer>
  ${extraScript ? `<script>${extraScript}</script>` : ""}
</body>
</html>`;
}

function subscribeBlock() {
  if (SUBSCRIBE_ACTION) {
    return `<div class="subscribe-box" id="alerts">
      <div>
        <strong>Weekly License-Flip Digest (Free)</strong>
        <div class="muted small">One short email every Monday with verified license shifts, forks, and archive warnings. Zero spam.</div>
      </div>
      <form class="subscribe-form" method="post" action="${esc(SUBSCRIBE_ACTION)}" target="_blank" rel="noopener">
        <input type="email" name="email" placeholder="you@company.com" required aria-label="Email address" />
        <button class="btn btn-primary" type="submit">Subscribe Free</button>
      </form>
    </div>`;
  }
  return `<div class="subscribe-box" id="alerts">
    <div>
      <strong>Weekly License-Flip Digest (Free)</strong>
      <div class="muted small">Get verified license shifts &amp; archive warnings every Monday via RSS or email. Zero spam.</div>
    </div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <a class="btn btn-primary" href="${urlPath("/feed.xml")}">Follow RSS Feed</a>
      <a class="btn" href="mailto:${esc(SPONSOR_EMAIL)}?subject=Subscribe%20to%20LicenseFlip%20Weekly%20Digest&amp;body=Hi%2C%20please%20add%20me%20to%20the%20free%20LicenseFlip%20Weekly%20Digest.">Email Digest</a>
    </div>
  </div>`;
}

function renderAltLink(repoName, trackedSet) {
  if (trackedSet && trackedSet.has(repoName)) {
    return `<a href="${urlPath(`/repo/${esc(repoName)}/`)}">${esc(repoName)}</a>`;
  }
  return `<a href="https://github.com/${esc(repoName)}" target="_blank" rel="noopener noreferrer">${esc(repoName)} ↗</a>`;
}

function healthColor(score) {
  if (score >= 75) return "#3fb950";
  if (score >= 45) return "#d29922";
  return "#f85149";
}

let SITE_LAST_SYNC = null;
function lastSyncNote() {
  return SITE_LAST_SYNC ? `, last sync ${esc(SITE_LAST_SYNC)}` : "";
}

function buildStatusDonutHtml(repoRows) {
  const specs = [
    { key: "OSI Permissive", label: "OSI Permissive", color: "#3fb950" },
    { key: "Review Required", label: "Review Required", color: "#79c0ff" },
    { key: "OSI Copyleft", label: "OSI Copyleft", color: "#d29922" },
    { key: "Restrictive / Non-OSI", label: "Restrictive / Non-OSI", color: "#f85149" },
    { key: "Archived", label: "Archived", color: "#a40e26" }
  ];
  const counts = {};
  for (const r of repoRows) counts[r.status.text] = (counts[r.status.text] || 0) + 1;
  const total = Math.max(1, repoRows.length);
  const r = 64, c = 2 * Math.PI * r;
  let offset = 0;
  const segs = specs.map((s) => {
    const val = counts[s.key] || 0;
    const len = (val / total) * c;
    const svg = val > 0
      ? `<circle cx="90" cy="90" r="${r}" fill="none" stroke="${s.color}" stroke-width="20" stroke-dasharray="${len.toFixed(2)} ${(c - len).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 90 90)" />`
      : "";
    offset += len;
    return svg;
  }).join("");
  const legend = specs.map((s) => {
    const val = counts[s.key] || 0;
    const pct = Math.round((val / total) * 100);
    return `<div class="legend-row">
      <div class="legend-left"><span class="legend-dot" style="background:${s.color}"></span><span>${esc(s.label)}</span></div>
      <span class="mono small"><strong>${val}</strong> <span class="muted">(${pct}%)</span></span>
    </div>`;
  }).join("");
  return `<div class="chart-card">
    <h3>License Status Breakdown</h3>
    <p class="chart-sub">Effective status across ${repoRows.length} tracked repos (includes curated overlays).</p>
    <div class="donut-wrap">
      <svg class="donut-svg" viewBox="0 0 180 180" role="img" aria-label="License status breakdown donut chart">
        <circle cx="90" cy="90" r="${r}" fill="none" stroke="#e6e8eb" stroke-width="20" />
        ${segs}
        <text x="90" y="85" text-anchor="middle" fill="#1a1d21" font-size="28" font-weight="800">${repoRows.length}</text>
        <text x="90" y="106" text-anchor="middle" fill="#555d66" font-size="11" font-family="ui-monospace,monospace">REPOS</text>
      </svg>
      <div class="donut-legend">${legend}</div>
    </div>
    <p class="source-note"><strong>Source:</strong> LicenseFlip watchlist snapshot from the GitHub API${lastSyncNote()}.</p>
  </div>`;
}

function buildCategoryBarHtml(repoRows) {
  const byCat = {};
  for (const r of repoRows) {
    if (!byCat[r.category]) byCat[r.category] = { total: 0, noassert: 0 };
    byCat[r.category].total++;
    if (r.snap?.spdx_id === "NOASSERTION") byCat[r.category].noassert++;
  }
  const rows = Object.entries(byCat)
    .map(([cat, v]) => ({ cat, ...v, pct: Math.round((v.noassert / Math.max(1, v.total)) * 100) }))
    .sort((a, b) => b.pct - a.pct || b.noassert - a.noassert);
  return `<div class="chart-card">
    <h3>Raw GitHub NOASSERTION Rate by Category</h3>
    <p class="chart-sub">Sorted highest first — shows where automated SPDX checks miss custom licenses.</p>
    <div class="hbar-list">
      ${rows.map((row) => `<div class="hbar-row">
        <span class="mono">${esc(row.cat)}</span>
        <div class="hbar-track"><div class="hbar-fill" style="width:${row.pct}%"></div></div>
        <span class="hbar-val mono">${row.noassert}/${row.total} (${row.pct}%)</span>
      </div>`).join("")}
    </div>
    <p class="source-note"><strong>Source:</strong> Raw SPDX values reported by the GitHub API for each tracked repository${lastSyncNote()}.</p>
  </div>`;
}

function renderColorKey() {
  return `<div class="color-key" aria-label="License color guide">
    <strong style="color:var(--text);">Quick guide:</strong>
    <span class="key-item"><span class="legend-dot" style="background:#3fb950"></span>Permissive (MIT/Apache/BSD)</span>
    <span class="key-item"><span class="legend-dot" style="background:#d29922"></span>Copyleft (AGPL/GPL/MPL)</span>
    <span class="key-item"><span class="legend-dot" style="background:#f85149"></span>Restrictive (BSL/SSPL/FSL)</span>
    <span class="key-item"><span class="legend-dot" style="background:#79c0ff"></span>Review (NOASSERTION/custom)</span>
    <span class="key-item"><span class="legend-dot" style="background:#a40e26"></span>Archived</span>
  </div>`;
}


// Event grouping: classic relicensing records vs. observations made by the daily GitHub API sync.
function isArchiveNotice(evt) {
  return evt.event_type === "repo_archived" || evt.event_type === "stale_180d";
}
function isClassicRelicensing(evt) {
  return evt.origin === "historical_seed" && evt.event_type === "license_change";
}
function eventKindLabel(evt) {
  if (evt.event_type === "repo_archived") return "Archive notice";
  if (evt.event_type === "stale_180d") return "Inactivity notice";
  if (isClassicRelicensing(evt)) return "Classic relicensing";
  return "License change";
}

// Server-side mirror of the browser scanner's matching, used only to pre-render a static example result.
function scanMatchToken(raw, tok) {
  if (!tok) return false;
  const escaped = tok.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp("(^|[^a-z0-9@/_-])" + escaped + "($|[^a-z0-9/_-])");
  return re.test(raw);
}
function scanStack(rawText, scanIndex) {
  const raw = rawText.toLowerCase();
  const hits = [];
  for (const item of scanIndex) {
    const shortName = (item.repo.split("/")[1] || "").toLowerCase();
    let matched = scanMatchToken(raw, item.repo) || (shortName.length >= 3 && scanMatchToken(raw, shortName));
    if (!matched) matched = item.docker.some((d) => scanMatchToken(raw, d));
    if (!matched) matched = item.npm.some((n) => scanMatchToken(raw, n));
    if (matched) hits.push(item);
  }
  return hits;
}
const SCAN_PALETTE = [
  { k: "OSI Permissive", label: "Permissive", c: "#3fb950" },
  { k: "OSI Copyleft", label: "Copyleft", c: "#d29922" },
  { k: "Restrictive / Non-OSI", label: "Restrictive", c: "#f85149" },
  { k: "Review Required", label: "Review", c: "#79c0ff" },
  { k: "Archived", label: "Archived", c: "#a40e26" }
];
function renderScanResultHtml(hits, trackedSet) {
  if (!hits.length) return '<div class="card"><strong>No matches in current watchlist.</strong></div>';
  const counts = {};
  for (const h of hits) counts[h.status] = (counts[h.status] || 0) + 1;
  const barSegs = SCAN_PALETTE.map((p) => {
    const n = counts[p.k] || 0;
    return n > 0 ? `<div style="width:${((n / hits.length) * 100).toFixed(1)}%;background:${p.c};" title="${p.label}: ${n}"></div>` : "";
  }).join("");
  const tiles = SCAN_PALETTE.map((p) => {
    const n = counts[p.k] || 0;
    return `<div class="scan-tile"><div class="sk"><span class="legend-dot" style="background:${p.c};display:inline-block;margin-right:6px;vertical-align:middle;"></span>${p.label}</div><div class="sv">${n}</div></div>`;
  }).join("");
  const rows = hits
    .map((h) => {
      const altText = h.alts.length
        ? h.alts.map((a) => renderAltLink(a.repo, trackedSet) + ` (${esc(a.spdx)})`).join(", ")
        : '<span class="muted">—</span>';
      return `<tr><td><a href="${urlPath(`/repo/${esc(h.repo)}/`)}"><strong>${esc(h.name)}</strong></a><div class="mono small muted">${esc(h.repo)}</div></td><td class="mono small">${esc(h.spdx)}</td><td><span class="badge ${esc(h.cls)}">${esc(h.status)}</span></td><td class="mono small">${h.events}</td><td class="small">${altText}</td></tr>`;
    })
    .join("\n");
  return `<div class="scan-summary"><strong style="font-size:.95rem;">Stack Risk Breakdown (${hits.length} matched)</strong><div class="stacked-bar">${barSegs}</div><div class="scan-tiles">${tiles}</div></div>
          <div class="table-wrap"><table><thead><tr><th>Component</th><th>SPDX</th><th>Status</th><th>Events</th><th>OSI Alternatives</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function renderEventCard(evt, trackedSet) {
  const link = evt.evidence?.commit_url || evt.evidence?.source_url || "#";
  const dateStr = evt.evidence?.event_date || (evt.evidence?.detected_at || "").slice(0, 10);
  const altHtml = evt.alternatives?.length
    ? `<span class="muted small">· Alt: ${evt.alternatives.map((a) => renderAltLink(a, trackedSet)).join(", ")}</span>`
    : "";
  const newCls = evt.risk_level === "high" ? "new-high" : evt.risk_level === "medium" ? "new-med" : "new-ok";
  const flowHtml =
    evt.event_type === "repo_archived"
      ? `<span class="spdx-pill new-high">ARCHIVED (SPDX: ${esc(evt.new_spdx || "?")})</span>`
      : evt.event_type === "stale_180d"
        ? `<span class="spdx-pill new-med">INACTIVE 180d+ (${esc(evt.new_spdx || "?")})</span>`
        : `<span class="flow-chip"><span class="spdx-pill old">${esc(evt.old_spdx || "?")}</span><span class="muted">→</span><span class="spdx-pill ${newCls}">${esc(evt.new_spdx || "?")}</span></span>`;
  return `<article class="card">
    <div class="event-meta">
      <span class="badge ${badgeClass(evt.risk_level)}">${esc(evt.risk_level.toUpperCase())}</span>
      <span class="badge badge-info">${esc(eventKindLabel(evt))}</span>
      <a class="mono" href="${urlPath(`/repo/${esc(evt.repo)}/`)}"><strong>${esc(evt.repo)}</strong></a>
      ${flowHtml}
      <span class="muted small">${esc(dateStr)}</span>
    </div>
    <p style="margin:6px 0 8px;">${esc(evt.summary_en)}</p>
    <div class="small">
      <a href="${esc(link)}" target="_blank" rel="noopener noreferrer">Verified source ↗</a>
      ${altHtml}
    </div>
  </article>`;
}

function main() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });

  const watchlist = readJson(path.join(ROOT, "data", "watchlist.json"), []);
  const trackedSet = new Set(watchlist.map((w) => w.repo));
  const alternatives = readJson(path.join(ROOT, "data", "alternatives.json"), {});
  const events = readJson(path.join(ROOT, "data", "events.json"), []);
  const snapshot = readJson(path.join(ROOT, "data", "snapshots", "latest.json"), { repos: {}, generated_at: null });

  const eventsByRepo = new Map();
  for (const e of events) {
    if (!eventsByRepo.has(e.repo)) eventsByRepo.set(e.repo, []);
    eventsByRepo.get(e.repo).push(e);
  }

  writeOut("assets/style.css", CSS);
  const ogSrc = path.join(ROOT, "assets", "og-card.png");
  if (fs.existsSync(ogSrc)) {
    fs.mkdirSync(path.join(DIST, "assets"), { recursive: true });
    fs.copyFileSync(ogSrc, path.join(DIST, "assets", "og-card.png"));
  }

  const highRiskCount = events.filter((e) => e.risk_level === "high").length;
  const lastSync = snapshot.generated_at ? snapshot.generated_at.slice(0, 10) : "Pending first live sync";
  SITE_LAST_SYNC = snapshot.generated_at ? lastSync : null;

  // Build rows & client-side lookup index
  const repoRows = watchlist.map((w) => {
    const snap = snapshot.repos?.[w.repo] || null;
    const repoEvents = eventsByRepo.get(w.repo) || [];
    const latestEvt = repoEvents[0] || null;
    const spdx =
      snap?.spdx_id && snap.spdx_id !== "NOASSERTION" && snap.spdx_id !== "NONE"
        ? snap.spdx_id
        : latestEvt?.new_spdx || snap?.spdx_id || null;
    const status = statusLabel(spdx, snap?.archived);
    const health = snap ? computeHealthScore(snap) : null;
    const staleDays = snap ? daysSince(snap.pushed_at) : null;
    const alts = alternatives[w.repo] || [];
    return { ...w, snap, spdx, status, health, staleDays, repoEvents, alts };
  });

  // 1. Index Page (/)
  const tableRowsHtml = repoRows
    .map((r) => {
      const searchBlob = `${r.repo} ${r.display_name} ${r.category} ${r.spdx || ""} ${r.status.text}`.toLowerCase();
      return `<tr data-search="${esc(searchBlob)}" data-cat="${esc(r.category)}" data-status="${esc(r.status.text)}">
        <td><a href="${urlPath(`/repo/${esc(r.repo)}/`)}"><strong>${esc(r.display_name)}</strong></a><div class="mono muted small">${esc(r.repo)}</div></td>
        <td><span class="badge badge-info">${esc(r.category)}</span></td>
        <td class="mono small">${esc(r.spdx || "Syncing")}</td>
        <td><span class="badge ${r.status.cls}">${esc(r.status.text)}</span></td>
        <td class="mono small">${r.health !== null ? `<div class="health-cell"><div class="health-bar"><div class="health-fill" style="width:${r.health}%;background:${healthColor(r.health)}"></div></div><span>${r.health}</span></div>` : "—"}</td>
        <td class="mono small" style="white-space:nowrap;">${r.repoEvents.length > 0 ? `${r.repoEvents.length} event(s)` : "Clean"}</td>
      </tr>`;
    })
    .join("\n");

  const indexBody = `
    <section class="hero">
      <h1>Never get blindsided by an open-source license change.</h1>
      <p class="lead">Source-linked monitoring of relicensing events, BSL/SSPL/FSL shifts, and archived self-hosted repositories — new detections link to Git commits; historical shifts link to official announcements.</p>
      <div class="hero-actions">
        <a class="btn btn-primary" href="${urlPath("/scan/")}">Scan Your Stack Free →</a>
        <a class="btn" href="${urlPath("/history/")}">View Classic Relicensing Timeline</a>
      </div>
      ${subscribeBlock()}
      <div class="stats">
        <div class="stat"><div class="k">Tracked Repos</div><div class="v">${watchlist.length}</div></div>
        <div class="stat"><div class="k">Verified Events</div><div class="v">${events.length}</div></div>
        <div class="stat"><div class="k">High-Risk Shifts</div><div class="v">${highRiskCount}</div></div>
        <div class="stat"><div class="k">Last API Sync</div><div class="v" style="font-size:1.05rem;">${esc(lastSync)}</div></div>
      </div>
      <div class="charts-grid">
        ${buildStatusDonutHtml(repoRows)}
        ${buildCategoryBarHtml(repoRows)}
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <h2>Latest Verified License Shifts</h2>
        <a href="${urlPath("/history/")}">Full timeline →</a>
      </div>
      ${events.slice(0, 5).map((e) => renderEventCard(e, trackedSet)).join("\n")}
    </section>

    <section class="section report-split">
      <div class="report-main">
      <div class="section-head">
        <h2>Watched Repositories</h2>
        <span class="muted small" id="count-label">Showing ${repoRows.length} repositories</span>
      </div>
      ${renderColorKey()}
      <div class="table-wrap">
        <table>
          <thead><tr><th>Repository</th><th>Category</th><th>SPDX</th><th>Status</th><th>Health</th><th>History</th></tr></thead>
          <tbody id="repo-tbody">${tableRowsHtml}</tbody>
        </table>
      </div>
      <p class="source-note"><strong>Source:</strong> LicenseFlip watchlist and GitHub API snapshot${lastSyncNote()}. Health is a maintenance score computed from repository activity.</p>
      </div>
      <aside class="filter-panel" aria-label="Filter repositories">
        <h3>Filter repositories</h3>
      <div class="filters">
        <label for="q">Search</label>
        <input id="q" type="search" placeholder="Search repo, name, or SPDX (e.g. redis, BSL, MIT)..." />
        <label for="cat">Category</label>
        <select id="cat">
          <option value="">All Categories</option>
          ${[...new Set(watchlist.map((w) => w.category))].sort().map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("")}
        </select>
        <label for="st">Status</label>
        <select id="st">
          <option value="">All Statuses</option>
          <option value="OSI Permissive">OSI Permissive</option>
          <option value="OSI Copyleft">OSI Copyleft</option>
          <option value="Restrictive / Non-OSI">Restrictive / Non-OSI</option>
          <option value="Archived">Archived</option>
          <option value="Pending Sync">Pending Sync</option>
        </select>
      </div>
      </aside>
    </section>
  `;

  const indexScript = `
    (function(){
      var q = document.getElementById('q'), cat = document.getElementById('cat'), st = document.getElementById('st');
      var rows = Array.prototype.slice.call(document.querySelectorAll('#repo-tbody tr'));
      var label = document.getElementById('count-label');
      function apply(){
        var qv = q.value.trim().toLowerCase(), cv = cat.value, sv = st.value, shown = 0;
        rows.forEach(function(tr){
          var ok = (!qv || tr.dataset.search.indexOf(qv) !== -1)
                && (!cv || tr.dataset.cat === cv)
                && (!sv || tr.dataset.status === sv);
          tr.style.display = ok ? '' : 'none';
          if (ok) shown++;
        });
        label.textContent = 'Showing ' + shown + ' repositories';
      }
      q.addEventListener('input', apply);
      cat.addEventListener('change', apply);
      st.addEventListener('change', apply);
    })();
  `;

  writeOut(
    "index.html",
    layout({
      title: "LicenseFlip — Open-Source License Change & Archive Tracker",
      description: "Daily GitHub API tracker for open-source relicensing, source-available shifts, and maintenance risks with a free browser-only stack scanner.",
      active: "home",
      body: indexBody,
      extraScript: indexScript
    })
  );

  // 2. History Page (/history/)
  const classicEvents = events.filter((e) => isClassicRelicensing(e));
  const observedEvents = events.filter((e) => !isClassicRelicensing(e));
  writeOut(
    "history/index.html",
    layout({
      title: "Classic Relicensing Timeline — LicenseFlip",
      description: "Verified timeline of major open-source projects that changed licenses, added copyleft/source-available terms, or inspired OSI-approved forks.",
      active: "history",
      body: `
        <section class="hero" style="padding-bottom:10px;">
          <h1>Relicensing Timeline</h1>
          <p class="lead">Every entry links directly to an official license announcement, legal page, or Git commit SHA. Classic relicensing records are listed separately from archive notices observed by the daily sync.</p>
        </section>
        <section class="section">
          <div class="section-head">
            <h2>Classic relicensing (${classicEvents.length})</h2>
          </div>
          <p class="muted small">Historical license changes, each linked to an official announcement or commit. These are the relicensing records behind the timeline.</p>
          ${classicEvents.length ? classicEvents.map((e) => renderEventCard(e, trackedSet)).join("\n") : `<div class="card muted">No classic relicensing records yet.</div>`}
        </section>
        <section class="section">
          <div class="section-head">
            <h2>Observed by the daily sync (${observedEvents.length})</h2>
          </div>
          <p class="muted small">Archive and maintenance notices recorded when the GitHub API sync ran, including baseline-sync observations. These are not license changes: the SPDX shown is the license the repository still carries.</p>
          ${observedEvents.length ? observedEvents.map((e) => renderEventCard(e, trackedSet)).join("\n") : `<div class="card muted">No archive or maintenance observations recorded yet.</div>`}
        </section>
        <section class="section">${subscribeBlock()}</section>
      `
    })
  );

  // 3. Free Browser-Side Stack Scanner (/scan/)
  const scanIndex = repoRows.map((r) => ({
    repo: r.repo,
    name: r.display_name,
    spdx: r.spdx || "Check repo",
    status: r.status.text,
    cls: r.status.cls,
    docker: r.docker_aliases || [],
    npm: r.npm_aliases || [],
    events: r.repoEvents.length,
    alts: r.alts.map((a) => ({ repo: a.repo, spdx: a.spdx, tracked: trackedSet.has(a.repo) }))
  }));

  const SCAN_SAMPLES = {
    default: "services:\n  db:\n    image: postgres:16\n  cache:\n    image: redis:7.4\n  search:\n    image: elasticsearch:8.15.0\n  automation:\n    image: n8nio/n8n:latest\n  storage:\n    image: minio/minio:latest\n",
    ai: "services:\n  llm:\n    image: ollama/ollama:latest\n  chat-ui:\n    image: ghcr.io/open-webui/open-webui:main\n  gateway:\n    image: ghcr.io/berriai/litellm:main-latest\n  workflow:\n    image: flowiseai/flowise:latest\n  vectors:\n    image: qdrant/qdrant:latest\n",
    selfhost: "services:\n  photos:\n    image: ghcr.io/immich-app/immich-server:release\n  passwords:\n    image: vaultwarden/server:latest\n  files:\n    image: nextcloud:latest\n  media:\n    image: jellyfin/jellyfin:latest\n  home:\n    image: ghcr.io/home-assistant/home-assistant:stable\n  backend:\n    image: ghcr.io/pocketbase/pocketbase:latest\n"
  };

  const scanBody = `
    <section class="hero" style="padding-bottom:10px;">
      <h1>Free Local Stack Scanner</h1>
      <p class="lead">Paste your <code>package.json</code> or <code>docker-compose.yml</code> below. <strong>Everything runs 100% in your browser</strong> — zero bytes are uploaded to any server.</p>
    </section>
    <section class="section">
      <div class="card">
        <label for="stack-input" class="small muted" style="display:block;margin-bottom:8px;">Paste package.json, docker-compose.yml, or a plain list of image/package names:</label>
        <textarea id="stack-input" placeholder='services:
  cache:
    image: redis:7.4
  search:
    image: elasticsearch:8.15.0
  workflow:
    image: n8nio/n8n:latest'></textarea>
        <div style="margin-top:12px;display:flex;gap:10px;flex-wrap:wrap;">
          <button class="btn btn-primary" id="run-scan" type="button">Scan Stack Locally</button>
          <button class="btn" id="load-sample" type="button" data-sample="default">Load Sample docker-compose.yml</button>
          <button class="btn" id="load-sample-ai" type="button" data-sample="ai">Load AI Stack Sample</button>
          <button class="btn" id="load-sample-selfhost" type="button" data-sample="selfhost">Load Self-Hosted Sample</button>
        </div>
      </div>
      <div id="scan-results" class="section"></div>
    </section>
    <section class="section" id="scan-example">
      <div class="section-head">
        <h2>Example scan result</h2>
        <span class="muted small">Sample docker-compose.yml (postgres, redis, elasticsearch, n8n, minio)</span>
      </div>
      <p class="muted small">This example is written into the page at build time from the same watchlist snapshot the scanner uses, so it is visible even without JavaScript. Running a scan above replaces only the live results panel. The scanner still runs entirely in your browser and uploads nothing.</p>
      <pre class="codebox">${esc(SCAN_SAMPLES.default)}</pre>
      ${renderScanResultHtml(scanStack(SCAN_SAMPLES.default, scanIndex), trackedSet)}
    </section>
  `;

  const scanScript = `
    (function(){
      var BASE = ${JSON.stringify(BASE_PATH)};
      var INDEX = ${JSON.stringify(scanIndex)};
      var input = document.getElementById('stack-input');
      var out = document.getElementById('scan-results');
      function escHtml(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
      function matchToken(raw, tok){
        if (!tok) return false;
        var escaped = tok.toLowerCase().replace(/[.*+?^$(){}|[\\]\\\\]/g, '\\\\$&');
        var re = new RegExp('(^|[^a-z0-9@/_-])' + escaped + '($|[^a-z0-9/_-])');
        return re.test(raw);
      }
      function run(){
        var raw = input.value.toLowerCase();
        if (!raw.trim()) { out.innerHTML = '<div class="card muted">Paste a file above to scan.</div>'; return; }
        var hits = [];
        INDEX.forEach(function(item){
          var shortName = (item.repo.split('/')[1] || '').toLowerCase();
          var matched = matchToken(raw, item.repo) || (shortName.length >= 3 && matchToken(raw, shortName));
          if (!matched) item.docker.forEach(function(d){ if (matchToken(raw, d)) matched = true; });
          if (!matched) item.npm.forEach(function(n){ if (matchToken(raw, n)) matched = true; });
          if (matched) hits.push(item);
        });
        if (!hits.length) {
          out.innerHTML = '<div class="card"><strong>No matches in current watchlist (' + INDEX.length + ' repos).</strong><div class="muted small" style="margin-top:4px;">Want us to track a dependency you rely on? Suggest it via GitHub PR to <code>data/watchlist.json</code>.</div></div>';
          return;
        }
        var rows = hits.map(function(h){
          var altText = h.alts.length ? h.alts.map(function(a){
            var link = a.tracked
              ? '<a href="' + BASE + '/repo/' + escHtml(a.repo) + '/">' + escHtml(a.repo) + '</a>'
              : '<a href="https://github.com/' + escHtml(a.repo) + '" target="_blank" rel="noopener noreferrer">' + escHtml(a.repo) + ' ↗</a>';
            return link + ' (' + escHtml(a.spdx) + ')';
          }).join(', ') : '<span class="muted">—</span>';
          return '<tr><td><a href="' + BASE + '/repo/' + escHtml(h.repo) + '/"><strong>' + escHtml(h.name) + '</strong></a><div class="mono small muted">' + escHtml(h.repo) + '</div></td>'
            + '<td class="mono small">' + escHtml(h.spdx) + '</td>'
            + '<td><span class="badge ' + escHtml(h.cls) + '">' + escHtml(h.status) + '</span></td>'
            + '<td class="mono small">' + h.events + '</td>'
            + '<td class="small">' + altText + '</td></tr>';
        }).join('');
        var counts = { 'OSI Permissive': 0, 'OSI Copyleft': 0, 'Restrictive / Non-OSI': 0, 'Review Required': 0, 'Archived': 0 };
        hits.forEach(function(h){ counts[h.status] = (counts[h.status] || 0) + 1; });
        var palette = [
          { k: 'OSI Permissive', label: 'Permissive', c: '#3fb950' },
          { k: 'OSI Copyleft', label: 'Copyleft', c: '#d29922' },
          { k: 'Restrictive / Non-OSI', label: 'Restrictive', c: '#f85149' },
          { k: 'Review Required', label: 'Review', c: '#79c0ff' },
          { k: 'Archived', label: 'Archived', c: '#a40e26' }
        ];
        var barSegs = palette.map(function(p){
          var n = counts[p.k] || 0;
          return n > 0 ? '<div style="width:' + ((n / hits.length) * 100).toFixed(1) + '%;background:' + p.c + ';" title="' + p.label + ': ' + n + '"></div>' : '';
        }).join('');
        var tiles = palette.map(function(p){
          var n = counts[p.k] || 0;
          return '<div class="scan-tile"><div class="sk"><span class="legend-dot" style="background:' + p.c + ';display:inline-block;margin-right:6px;vertical-align:middle;"></span>' + p.label + '</div><div class="sv">' + n + '</div></div>';
        }).join('');
        var summaryHtml = '<div class="scan-summary"><strong style="font-size:.95rem;">Stack Risk Breakdown (' + hits.length + ' matched)</strong>'
          + '<div class="stacked-bar">' + barSegs + '</div>'
          + '<div class="scan-tiles">' + tiles + '</div></div>';
        out.innerHTML = summaryHtml
          + '<div class="table-wrap"><table><thead><tr><th>Component</th><th>SPDX</th><th>Status</th><th>Events</th><th>OSI Alternatives</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
      }
      document.getElementById('run-scan').addEventListener('click', run);
      var SAMPLES = ${JSON.stringify(SCAN_SAMPLES)};
      document.querySelectorAll('[data-sample]').forEach(function(btn){
        btn.addEventListener('click', function(){
          input.value = SAMPLES[btn.getAttribute('data-sample')] || '';
          run();
        });
      });
    })();
  `;

  writeOut(
    "scan/index.html",
    layout({
      title: "Free Local Stack License Scanner — LicenseFlip",
      description: "Scan package.json or docker-compose.yml locally in your browser to detect relicensed, non-OSI, or risky open-source dependencies.",
      active: "scan",
      body: scanBody,
      extraScript: scanScript
    })
  );

  // 4. Sponsor Page (/sponsor/)
  writeOut(
    "sponsor/index.html",
    layout({
      title: "Sponsor LicenseFlip — Reach DevOps & Self-Hosters",
      description: "Simple, ad-blocker-friendly weekly sponsorships across LicenseFlip tracker pages and our weekly digest email.",
      active: "sponsor",
      body: `
        <section class="hero" style="padding-bottom:10px;">
          <h1>Sponsor LicenseFlip</h1>
          <p class="lead">Reach developers, DevOps engineers, and self-hosters actively evaluating open-source stacks and licensing risk.</p>
        </section>
        <div class="grid-2 section">
          <div class="card">
            <h3 style="margin-top:0;">Weekly Sponsor Slot — $49 / week</h3>
            <p class="muted small">Launch pricing while growing our early subscriber base.</p>
            <ul class="small" style="padding-left:18px;">
              <li>Clean text-only banner across all tracker &amp; scanner pages (no popups, ad-blocker friendly)</li>
              <li>One concise mention + link in that week's License Digest email</li>
              <li>Limited to 1 sponsor per week</li>
            </ul>
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              ${
                SPONSOR_PAY_URL
                  ? `<a class="btn btn-primary" href="${esc(SPONSOR_PAY_URL)}" target="_blank" rel="noopener noreferrer">Book Weekly Slot ($49) →</a>`
                  : ""
              }
              <a class="btn ${SPONSOR_PAY_URL ? "" : "btn-primary"}" href="mailto:${esc(SPONSOR_EMAIL)}?subject=LicenseFlip%20Weekly%20Sponsor">Email ${esc(SPONSOR_EMAIL)}</a>
            </div>
            ${
              SPONSOR_PAY_URL
                ? `<p class="muted small" style="margin:10px 0 0;">After checkout, reply to the receipt email or contact ${esc(SPONSOR_EMAIL)} with your 100-char sponsor copy and URL. Goes live within 24 hours.</p>`
                : ""
            }
          </div>
          <div class="card">
            <h3 style="margin-top:0;">Upcoming Pro Monitoring (Waitlist)</h3>
            <p class="muted small">Want automated alerts on your own GitHub org repositories?</p>
            <ul class="small" style="padding-left:18px;">
              <li><strong>Free:</strong> Public tracker, local browser scanner, weekly digest</li>
              <li><strong>Pro ($9/mo planned):</strong> Personal watchlist + instant Email/Slack/Webhook alerts</li>
              <li><strong>Team ($29/mo planned):</strong> Org-wide GitHub App scanning &amp; SPDX/CSV reports</li>
            </ul>
            <p class="muted small">Pro and Team are planned and not on sale yet. Join the waitlist by email; nothing is charged.</p>
            <div style="display:flex;gap:10px;flex-wrap:wrap;">
              <a class="btn btn-primary" href="mailto:${esc(SPONSOR_EMAIL)}?subject=LicenseFlip%20Pro%20Waitlist%20(%249%2Fmo)&amp;body=Hi%2C%20please%20add%20me%20to%20the%20LicenseFlip%20Pro%20waitlist.">Join Pro Waitlist ($9/mo planned)</a>
              <a class="btn" href="mailto:${esc(SPONSOR_EMAIL)}?subject=LicenseFlip%20Team%20Waitlist%20(%2429%2Fmo)&amp;body=Hi%2C%20please%20add%20me%20to%20the%20LicenseFlip%20Team%20waitlist.">Join Team Waitlist ($29/mo planned)</a>
            </div>
          </div>
        </div>
      `
    })
  );

  // 5. Per-repo pages (/repo/<owner>/<name>/) + SVG badges (/badge/<owner>/<name>.svg)
  const urls = [`${SITE_URL}/`, `${SITE_URL}/history/`, `${SITE_URL}/scan/`, `${SITE_URL}/sponsor/`];

  for (const r of repoRows) {
    urls.push(`${SITE_URL}/repo/${r.repo}/`);
    const badgeColor =
      r.status.cls === "badge-high" ? "#da3633" :
      r.status.cls === "badge-med" ? "#9e6a03" :
      r.status.cls === "badge-ok" ? "#238636" : "#57606a";
    writeOut(`badge/${r.repo}.svg`, makeSvgBadge("LicenseFlip", r.status.text, badgeColor));

    const badgeMarkdown = `[![LicenseFlip](${SITE_URL}/badge/${r.repo}.svg)](${SITE_URL}/repo/${r.repo}/)`;
    const altsHtml = r.alts.length
      ? r.alts.map((a) => `<li>${renderAltLink(a.repo, trackedSet)} (<span class="mono">${esc(a.spdx)}</span>) — ${esc(a.note)}</li>`).join("")
      : `<li class="muted">No curated replacement listed yet.</li>`;

    const body = `
      <section class="hero" style="padding-bottom:14px;">
        <div class="small muted" style="margin-bottom:8px;"><a href="${urlPath("/")}">← Back to Radar</a> · ${esc(r.category)}</div>
        <h1>${esc(r.display_name)} <span class="badge ${r.status.cls}" style="vertical-align:middle;font-size:.82rem;">${esc(r.status.text)}</span></h1>
        <p class="mono muted">${esc(r.repo)} · <a href="https://github.com/${esc(r.repo)}" target="_blank" rel="noopener noreferrer">View on GitHub ↗</a></p>
      </section>
      <div class="stats">
        <div class="stat"><div class="k">Current SPDX</div><div class="v mono" style="font-size:1.1rem;">${esc(r.spdx || "Pending Sync")}</div></div>
        <div class="stat"><div class="k">Health Score</div><div class="repo-visual-card" style="margin-top:6px;">
          ${r.health !== null ? `<svg class="health-ring" viewBox="0 0 64 64"><circle cx="32" cy="32" r="26" fill="none" stroke="#e6e8eb" stroke-width="6"/><circle cx="32" cy="32" r="26" fill="none" stroke="${healthColor(r.health)}" stroke-width="6" stroke-dasharray="${((r.health / 100) * 163.36).toFixed(1)} 163.36" transform="rotate(-90 32 32)" stroke-linecap="round"/><text x="32" y="37" text-anchor="middle" fill="#1a1d21" font-size="14" font-weight="700" font-family="ui-monospace,monospace">${r.health}</text></svg>` : `<div class="v">—</div>`}
          <span class="small muted">${r.health !== null ? (r.health >= 75 ? "Healthy & active" : r.health >= 45 ? "Monitor closely" : "High maintenance risk") : ""}</span>
        </div></div>
        <div class="stat"><div class="k">Commercial Entity</div><div class="v" style="font-size:1rem;">${esc(r.known_commercial_entity || "Community / None")}</div></div>
        <div class="stat"><div class="k">Last Push</div><div class="v" style="font-size:1rem;">${r.staleDays !== null ? `${r.staleDays}d ago` : "—"}</div></div>
      </div>
      <section class="section">
        <h2>Verified License History</h2>
        ${r.repoEvents.length ? r.repoEvents.map((e) => renderEventCard(e, trackedSet)).join("\n") : `<div class="card muted">No relicensing or archive events recorded yet for this repository.</div>`}
      </section>
      <div class="grid-2 section">
        <div class="card">
          <h3 style="margin-top:0;">OSI-Approved Alternatives</h3>
          <ul class="small" style="padding-left:18px;">${altsHtml}</ul>
        </div>
        <div class="card">
          <h3 style="margin-top:0;">Embed Status Badge</h3>
          <p class="muted small">Add this badge to a README or internal doc:</p>
          <pre class="codebox">${esc(badgeMarkdown)}</pre>
        </div>
      </div>
      <section class="section">${subscribeBlock()}</section>
    `;

    writeOut(
      `repo/${r.repo}/index.html`,
      layout({
        title: `${r.display_name} License Status & Risk — LicenseFlip`,
        description: `Is ${r.display_name} (${r.repo}) still open source? Current SPDX: ${r.spdx || "pending"}. Track license changes, health score, and OSI-approved alternatives.`,
        active: "home",
        body
      })
    );
  }

  // 6. sitemap.xml, robots.txt, feed.xml
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${esc(u)}</loc></url>`).join("\n")}
</urlset>\n`;
  writeOut("sitemap.xml", sitemap);
  writeOut("robots.txt", `User-agent: *\nAllow: /\nSitemap: ${SITE_URL}/sitemap.xml\n`);

  const feedXsl = `<?xml version="1.0" encoding="utf-8"?>
<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform">
  <xsl:output method="html" version="1.0" encoding="UTF-8" indent="yes"/>
  <xsl:template match="/">
    <html lang="en">
      <head>
        <meta charset="utf-8"/>
        <meta name="viewport" content="width=device-width,initial-scale=1"/>
        <title><xsl:value-of select="/rss/channel/title"/></title>
        <link rel="stylesheet" href="${urlPath("/assets/style.css")}"/>
      </head>
      <body>
        <header class="nav">
          <div class="wrap nav-inner">
            <a class="brand" href="${urlPath("/")}"><span class="brand-dot"></span>LicenseFlip</a>
            <nav class="nav-links">
              <a href="${urlPath("/")}">← Back to Radar</a>
              <a href="${urlPath("/history/")}">History</a>
              <a href="${urlPath("/scan/")}">Free Scanner</a>
            </nav>
          </div>
        </header>
        <main class="wrap">
          <section class="hero" style="padding-bottom:14px;">
            <h1>LicenseFlip RSS Feed</h1>
            <p class="lead">This is a valid RSS 2.0 feed. Copy this page's URL into your RSS reader (Feedly, NetNewsWire, Reeder, Miniflux, etc.) to receive verified license-change &amp; archive alerts automatically.</p>
            <pre class="codebox">${esc(SITE_URL)}/feed.xml</pre>
          </section>
          <section class="section">
            <h2>Recent Verified Events</h2>
            <xsl:for-each select="/rss/channel/item">
              <article class="card">
                <div class="event-meta">
                  <strong><a target="_blank" rel="noopener noreferrer"><xsl:attribute name="href"><xsl:value-of select="link"/></xsl:attribute><xsl:value-of select="title"/></a></strong>
                </div>
                <p style="margin:6px 0 8px;"><xsl:value-of select="description"/></p>
                <div class="small muted"><xsl:value-of select="pubDate"/> · <a target="_blank" rel="noopener noreferrer"><xsl:attribute name="href"><xsl:value-of select="link"/></xsl:attribute>Verified source ↗</a></div>
              </article>
            </xsl:for-each>
          </section>
        </main>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>\n`;
  writeOut("assets/feed.xsl", feedXsl);

  const rssOrdered = [
    ...events.filter((e) => !isArchiveNotice(e)),
    ...events.filter((e) => isArchiveNotice(e))
  ];
  const rssItems = rssOrdered
    .slice(0, 20)
    .map((e) => {
      const link = e.evidence?.commit_url || e.evidence?.source_url || `${SITE_URL}/repo/${e.repo}/`;
      const pubDate = new Date(e.evidence?.event_date || e.evidence?.detected_at || Date.now()).toUTCString();
      const rssTitle =
        e.event_type === "repo_archived"
          ? `Archive notice [${e.risk_level.toUpperCase()}] ${e.repo}: Archived on GitHub (SPDX: ${e.new_spdx || "?"})`
          : e.event_type === "stale_180d"
            ? `Inactivity notice [${e.risk_level.toUpperCase()}] ${e.repo}: Inactive 180d+ (SPDX: ${e.new_spdx || "?"})`
            : `${isClassicRelicensing(e) ? "Classic relicensing" : "License change"} [${e.risk_level.toUpperCase()}] ${e.repo}: ${e.old_spdx} -> ${e.new_spdx}`;
      return `  <item>
    <title>${esc(rssTitle)}</title>
    <link>${esc(link)}</link>
    <guid isPermaLink="false">${esc(e.event_id)}</guid>
    <pubDate>${pubDate}</pubDate>
    <category>${esc(eventKindLabel(e))}</category>
    <description>${esc(e.summary_en)}</description>
  </item>`;
    })
    .join("\n");
  writeOut(
    "feed.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<?xml-stylesheet type="text/xsl" href="${urlPath("/assets/feed.xsl")}"?>
<rss version="2.0"><channel>
  <title>LicenseFlip — Open-Source License Change Tracker</title>
  <link>${esc(SITE_URL)}</link>
  <description>Source-linked open-source relicensing, source-available shifts, and maintenance alerts. License changes and classic relicensing records are listed before archive notices; each item title and category says which kind it is.</description>
${rssItems}
</channel></rss>\n`
  );

  console.log(`[05_build_site] Built ${repoRows.length} repo pages, ${repoRows.length} SVG badges, sitemap.xml, and feed.xml into dist/`);
}

main();
