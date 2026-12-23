// Held-out probe v5 (23 Dec 2026): fresh paraphrases written in everyday
// support language, deliberately avoiding the seed symptoms' exact wording
// and the hand-written signal vocabulary where natural. Purpose: measure
// semantic generalisation, not memorised keywords. Negatives are plausible
// tickets about the same surfaces with a different (or no) root cause.
export const heldoutParaphrases = [
  ["Payment provider callbacks keep getting refused since we swapped the signing credential", "webhook-dual-secret"],
  ["Our payment notifications fail authenticity checks after the credential changeover", "webhook-dual-secret"],
  ["Buyers are getting billed multiple times for a single purchase when the page is slow", "checkout-idempotency"],
  ["One purchase produced several identical orders after the customer tapped again", "checkout-idempotency"],
  ["The phone app refuses to connect, complains the server identity proof has lapsed", "tls-wildcard-renewal"],
  ["Browsers trust the site but the app endpoint identity check fails since last night", "tls-wildcard-renewal"],
  ["After moving hosts, people get sent back and forth between the sign-in screen and the return page", "oauth-cookie-domain"],
  ["Staff cannot stay signed in since the address change, it keeps cycling back to the start", "oauth-cookie-domain"],
  ["Customers cannot attach big videos, the gateway in front rejects anything over a few megabytes", "upload-proxy-limit"],
  ["Small pictures go through, hefty files are turned back by the front door server", "upload-proxy-limit"],
  ["The early-morning scheduled task fired repeatedly after we shipped the new version, sending the same report again", "cron-distributed-lock"],
  ["Our recurring background task ran more than once after the rollout", "cron-distributed-lock"],
  ["Catalogue results are hours out of date and removed items are still listed", "search-index-lag"],
  ["Finding products shows yesterday's data, the index is not catching up", "search-index-lag"],
  ["Phone alerts stopped reaching users after the latest app release, handset identifiers are being refused", "push-token-refresh"],
  ["Nobody receives app alerts any more since the update invalidated registrations", "push-token-refresh"],
  ["The realtime gateway keeps eating memory until it gets killed, stale connections pile up", "websocket-subscription-cleanup"],
  ["Live-connection server swells in memory because departed clients are never cleaned out", "websocket-subscription-cleanup"],
  ["Our receipts keep landing in the junk folder since we moved to a fresh sending address", "email-spf-warmup"],
  ["Transactional messages are treated as junk after the sender address change", "email-spf-warmup"],
  ["During the sale, real shoppers are being turned away as if they were abusers, everyone shares one address", "rate-limit-token-bucket"],
  ["Legitimate burst traffic is blocked with too-many-requests responses", "rate-limit-token-bucket"],
].map(([text, fixKey]) => ({ text, fixKey }));

export const heldoutNegatives = [
  "Payment provider logo on the callback page looks stretched",
  "Buyers want a discount when they purchase multiple items",
  "Phone app icon badge count is wrong after the update",
  "Staff want single sign-on for the internal wiki",
  "Customers ask for bigger video thumbnails on product pages",
  "The early-morning report should also go to the finance team",
  "Catalogue page colours clash with the new branding",
  "Nobody likes the new app alert sound since the update",
  "Realtime gateway dashboard chart is hard to read",
  "Receipts should include our tax number in the footer",
  "During the sale, shoppers want a countdown timer on the page",
  "It is not a duplicate billing problem, the invoice layout is broken",
];
