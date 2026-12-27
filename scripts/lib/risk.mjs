// Deterministic SPDX license classification & risk grading (no LLM guessing).

export const OSI_PERMISSIVE = new Set([
  "MIT",
  "Apache-2.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "ISC",
  "Unlicense",
  "0BSD",
  "Zlib",
  "PostgreSQL",
  "CC0-1.0",
  "BSL-1.0" // Boost Software License (NOT Business Source License!)
]);

export const OSI_COPYLEFT = new Set([
  "MPL-2.0",
  "GPL-2.0",
  "GPL-2.0-only",
  "GPL-2.0-or-later",
  "GPL-3.0",
  "GPL-3.0-only",
  "GPL-3.0-or-later",
  "LGPL-2.1",
  "LGPL-3.0",
  "AGPL-3.0",
  "AGPL-3.0-only",
  "AGPL-3.0-or-later",
  "EPL-2.0"
]);

export const STRONG_COPYLEFT = new Set([
  "AGPL-3.0",
  "AGPL-3.0-only",
  "AGPL-3.0-or-later",
  "GPL-3.0",
  "GPL-3.0-only",
  "GPL-3.0-or-later"
]);

export const KNOWN_RESTRICTIVE_PATTERNS = [
  /BSL-1\.1/i,
  /BUSL-1\.1/i,
  /SSPL/i,
  /RSAL/i,
  /ELV2/i,
  /FSL/i,
  /SUSTAINABLE/i,
  /COMMONS CLAUSE/i,
  /NON-COMMERCIAL/i,
  /ENTERPRISE/i,
  /PROPRIETARY/i,
  /CCL/i
];

export function classifySpdx(spdx) {
  if (!spdx || typeof spdx !== "string") return "unknown";
  const clean = spdx.trim();
  if (clean === "NOASSERTION" || clean === "NONE") return "unknown";
  if (KNOWN_RESTRICTIVE_PATTERNS.some((re) => re.test(clean))) return "restrictive";
  if (OSI_PERMISSIVE.has(clean)) return "permissive";
  if (OSI_COPYLEFT.has(clean)) return "copyleft";
  return "unknown";
}

export function isStrongCopyleft(spdx) {
  return Boolean(spdx && STRONG_COPYLEFT.has(spdx.trim()));
}

export function computeLicenseTransitionRisk(oldSpdx, newSpdx) {
  const oldClass = classifySpdx(oldSpdx);
  const newClass = classifySpdx(newSpdx);

  if (oldClass !== "restrictive" && newClass === "restrictive") {
    return { risk_level: "high", risk_reason: "spdx_to_non_osi" };
  }
  if (oldClass === "permissive" && isStrongCopyleft(newSpdx)) {
    return { risk_level: "medium", risk_reason: "permissive_to_copyleft" };
  }
  if (oldClass === "permissive" && newClass === "unknown") {
    return { risk_level: "medium", risk_reason: "license_became_ambiguous" };
  }
  if (oldClass === "restrictive" && (newClass === "permissive" || newClass === "copyleft")) {
    return { risk_level: "info", risk_reason: "osi_option_added" };
  }
  if (oldSpdx !== newSpdx) {
    return { risk_level: "low", risk_reason: "license_metadata_changed" };
  }
  return { risk_level: "info", risk_reason: "no_change" };
}

export function daysSince(isoDate, nowMs = Date.now()) {
  if (!isoDate) return null;
  const parsed = Date.parse(isoDate);
  if (Number.isNaN(parsed)) return null;
  return Math.floor((nowMs - parsed) / 86400000);
}

export function computeHealthScore(snapshot, nowMs = Date.now()) {
  let score = 100;
  if (!snapshot) return 50;
  if (snapshot.archived) return 10;

  const licClass = classifySpdx(snapshot.spdx_id);
  if (licClass === "restrictive") score -= 25;
  else if (isStrongCopyleft(snapshot.spdx_id)) score -= 10;
  else if (licClass === "unknown") score -= 15;

  const staleDays = daysSince(snapshot.pushed_at, nowMs);
  if (staleDays !== null) {
    if (staleDays > 365) score -= 40;
    else if (staleDays > 180) score -= 25;
    else if (staleDays > 90) score -= 10;
  }
  return Math.max(0, Math.min(100, score));
}
