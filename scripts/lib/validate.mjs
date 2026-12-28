// Strict validation helpers to prevent corrupted or hallucinated data entering events.json.

const VALID_EVENT_TYPES = new Set([
  "license_change",
  "license_sha_modified",
  "repo_archived",
  "stale_180d"
]);

const VALID_RISK_LEVELS = new Set(["high", "medium", "low", "info"]);
const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export function isValidHttpsUrl(url) {
  if (!url || typeof url !== "string") return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function validateEventRecord(evt) {
  const errors = [];
  if (!evt || typeof evt !== "object") return ["Event must be an object"];
  if (!evt.event_id || typeof evt.event_id !== "string") errors.push("Missing event_id");
  if (!REPO_PATTERN.test(evt.repo || "")) errors.push(`Invalid repo format: ${evt.repo}`);
  if (!VALID_EVENT_TYPES.has(evt.event_type)) errors.push(`Invalid event_type: ${evt.event_type}`);
  if (!VALID_RISK_LEVELS.has(evt.risk_level)) errors.push(`Invalid risk_level: ${evt.risk_level}`);
  if (!evt.summary_en || typeof evt.summary_en !== "string") errors.push("Missing summary_en");
  if (!evt.evidence || typeof evt.evidence !== "object") {
    errors.push("Missing evidence object");
  } else {
    const evidenceUrl = evt.evidence.commit_url || evt.evidence.source_url;
    if (!isValidHttpsUrl(evidenceUrl)) {
      errors.push(`Evidence must include a valid HTTPS commit_url or source_url (got: ${evidenceUrl})`);
    }
    if (evt.origin !== "historical_seed") {
      const repoUrl = `https://github.com/${evt.repo}`;
      if (evt.event_type === "repo_archived" || evt.event_type === "stale_180d") {
        const src = evt.evidence.source_url || evt.evidence.commit_url || "";
        if (src !== repoUrl && !src.startsWith(`${repoUrl}/`)) {
          errors.push(`Status event source_url must point to ${repoUrl}`);
        }
      } else {
        if (!evt.evidence.commit_url || !evt.evidence.commit_url.startsWith(`${repoUrl}/`)) {
          errors.push(`License event commit_url must point to ${repoUrl}/`);
        }
        if (!evt.evidence.commit_sha || !/^[a-f0-9]{7,40}$/i.test(evt.evidence.commit_sha)) {
          errors.push("License event must include valid commit_sha");
        }
      }
    }
  }
  return errors;
}

export function sanitizeUntrustedText(str, maxLen = 4000) {
  if (!str || typeof str !== "string") return "";
  // Strip control chars except newline/tab and cap length before any LLM summary step.
  return str.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").slice(0, maxLen).trim();
}
