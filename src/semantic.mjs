// Deterministic semantic canonicalization for incident language.
// Meko context_search is the production semantic layer; this local layer
// keeps the governed gate honest offline by mapping common incident
// synonyms to canonical concepts before scoring / signal checks, so a
// paraphrase in different words still matches the verified memory while
// near-miss negatives stay blocked by the signal + non-incident gates.
const PHRASES = [
  [/sign[- ]?on/g, "login"],
  [/sign[- ]?in/g, "login"],
  [/trust validation/g, "certificate"],
  [/turned away/g, "rejected"],
  [/pair of times/g, "twice"],
  [/a pair/g, "two"],
  [/post[- ]release/g, "deploy"],
  [/rolling release/g, "deploy"],
  [/client_max_body_size/g, "proxy limit"],
];
const SYNONYMS = {
  credentials: "secret", credential: "secret", keys: "secret", key: "secret",
  refused: "rejected", rejecting: "rejected", rejects: "rejected", denied: "rejected",
  billed: "charged", billing: "charged", shoppers: "customer", customers: "customer",
  resubmitting: "retry", resubmit: "retry", retrying: "retry", retries: "retry", repeated: "retry",
  handset: "mobile", phone: "mobile", device: "mobile",
  endpoint: "api", host: "api", hostname: "domain",
  bounced: "redirect", bouncing: "redirect", bounce: "redirect", loops: "loop", looping: "loop",
  sizable: "large", huge: "large", attachments: "upload", attachment: "upload",
  intermediary: "proxy",
  overnight: "nightly", batch: "job", executed: "ran", executes: "ran", execution: "ran",
  notifications: "notification", callbacks: "callback", webhooks: "webhook",
  orders: "order", charges: "charged", payments: "payment",
  uploads: "upload", uploading: "upload", files: "file",
  scheduled: "cron", scheduler: "cron", nightly: "cron",
  double: "twice", duplicate: "twice", duplicated: "twice",
  expired: "expiry", expiration: "expiry", validity: "expiry",
  stale: "lag", outdated: "lag", delayed: "lag",
  spam: "junk", limiter: "limit", throttled: "limit", throttling: "limit",
  disconnects: "disconnect", disconnected: "disconnect",
  exhausted: "exhaustion", exhausting: "exhaustion",
  timeouts: "timeout", timing: "timeout",
};
export function canonicalize(text) {
  let t = ` ${String(text).toLowerCase()} `;
  for (const [re, rep] of PHRASES) t = t.replace(re, rep);
  return t.replace(/[^a-z0-9\s-]/g, " ").split(/\s+/)
    .filter(Boolean)
    .map((w) => SYNONYMS[w] || w.replace(/(ing|ed|es|s)$/, (m) => (w.length > 5 ? "" : m)));
}
export function canonicalSet(text) { return new Set(canonicalize(text)); }
