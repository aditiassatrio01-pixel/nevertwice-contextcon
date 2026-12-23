// Synthetic incident corpus (no real customer data).
// `knowledge` = runbooks agents can diagnose from on first sight.
// `history`   = incidents a previous agent already solved; these become
//               shared memories only after reviewer promotion.
export const knowledge = [
  ["Webhook signature failures after secret rotation", "Payment webhooks return 401 signature mismatch after rotating the signing secret. Old secret remains cached by workers. Fix: dual-accept old and new secret during rotation window, restart webhook workers, replay failed events from the dead-letter queue.", ["webhook", "payments", "signature"]],
  ["Database connection pool exhaustion", "Requests time out with pool exhausted under load. Idle connections leak when transactions are not closed on error paths. Fix: wrap transactions in finally-close, set pool max and idle timeout, add pool wait-queue alert.", ["database", "pool", "timeout"]],
  ["OAuth redirect loop after domain change", "Users bounce between login and callback after moving to a new domain. Cookie domain still points at the old host. Fix: update cookie domain and registered redirect URIs, clear stale session cookies.", ["oauth", "login", "redirect"]],
  ["Duplicate orders from retried checkout", "Double charges and duplicate orders when clients retry checkout. No idempotency key on order creation. Fix: require Idempotency-Key header, store key with response for 24h, return stored response on retry.", ["checkout", "idempotency", "duplicate"]],
  ["Image uploads fail for large files", "Uploads over 10MB fail with 413 from the reverse proxy before reaching the app. Fix: raise proxy client_max_body_size, stream uploads to object storage with presigned URLs.", ["upload", "413", "proxy"]],
  ["Cron job runs twice after deploy", "Scheduled job executes twice after a rolling deploy because both old and new instances hold the scheduler. Fix: distributed lock with TTL around job execution, or single-leader election.", ["cron", "duplicate", "deploy"]],
  ["Search returns stale results", "Search index lags hours behind the database; deleted items still appear. Indexing queue consumer died silently. Fix: health-check the consumer, replay change-data-capture from last offset, alert on index lag.", ["search", "index", "stale"]],
  ["Mobile push notifications stopped", "Push notifications stop after app update; device tokens invalidated by provider. Fix: re-register tokens on app launch, prune invalid tokens on provider feedback, monitor delivery rate.", ["push", "mobile", "notifications"]],
  ["TLS certificate expired on API subdomain", "API clients fail with certificate expired on one subdomain while main site is fine. Renewal automation only covered apex domain. Fix: wildcard certificate or add subdomain to renewal list, alert 14 days before expiry.", ["tls", "certificate", "expired"]],
  ["Memory leak in websocket gateway", "Gateway memory grows until OOM kill; disconnected clients leave subscriptions behind. Fix: remove subscriptions on socket close, add heartbeat timeout, cap per-connection buffers.", ["websocket", "memory", "leak"]],
  ["Email landing in spam after IP change", "Transactional email goes to spam after moving to a new sending IP. SPF record missing new IP and no warm-up. Fix: update SPF/DKIM, warm up IP gradually, monitor bounce and complaint rates.", ["email", "spam", "spf"]],
  ["Rate limiter blocks legitimate traffic bursts", "Flash-sale traffic gets 429s while abuse is low. Fixed-window limiter counts per IP behind shared NAT. Fix: token bucket per API key plus IP, burst allowance, separate limits for authenticated users.", ["rate-limit", "429", "traffic"]],
];

export const history = [
  { symptom: "Payment webhook 401 signature mismatch right after we rotated the signing secret, orders stuck unpaid", fixKey: "webhook-dual-secret", signals: [["webhook","callback","notifications","payment"],["signature","secret"]], agent: "agent-ana" },
  { symptom: "Checkout retries created duplicate orders and double charges for the same cart", fixKey: "checkout-idempotency", signals: [["duplicate","twice","double","two"],["order","orders","checkout","charged","charges"]], agent: "agent-ana" },
  { symptom: "API subdomain TLS certificate expired, mobile app cannot connect but website works", fixKey: "tls-wildcard-renewal", signals: [["certificate","tls"],["expired","error","api","subdomain"]], agent: "agent-bimo" },
  { symptom: "Login redirect loop between sign-in page and callback after moving to new domain", fixKey: "oauth-cookie-domain", signals: [["login","oauth","sign"],["redirect","loop","callback","bouncing","loops"]], agent: "agent-bimo" },
  { symptom: "Large image uploads fail with 413 error before reaching the application server", fixKey: "upload-proxy-limit", signals: [["upload","uploads","uploading"],["413","large","big","proxy"]], agent: "agent-ana" },
  { symptom: "Scheduled cron job executed twice after rolling deploy, duplicate invoices sent", fixKey: "cron-distributed-lock", signals: [["cron","scheduled","nightly","job","scheduler"],["twice","double","duplicate","two"]], agent: "agent-citra" },
  { symptom: "Search results stale for hours, deleted products still appear in search index", fixKey: "search-index-lag", signals: [["search"],["stale","index","lag","deleted"]], agent: "agent-bimo" },
  { symptom: "Mobile push notifications stopped arriving after app update, device tokens invalid", fixKey: "push-token-refresh", signals: [["push","notification"],["token","mobile","arriving"]], agent: "agent-ana" },
  { symptom: "Websocket gateway memory leak grows until OOM, disconnected clients leave subscriptions", fixKey: "websocket-subscription-cleanup", signals: [["websocket"],["memory","leak","subscription","oom"]], agent: "agent-citra" },
  { symptom: "Transactional email landing in spam after sending IP change, SPF missing new IP", fixKey: "email-spf-warmup", signals: [["email","mail","spam"],["spam","spf","dkim","junk"]], agent: "agent-bimo" },
  { symptom: "Rate limiter blocks legitimate flash-sale traffic with 429 behind shared NAT", fixKey: "rate-limit-token-bucket", signals: [["rate","limit","429","throttled"],["traffic","burst","nat"]], agent: "agent-ana" },
];

// Held-out paraphrases: different words, same root cause. The benchmark
// measures whether a *different* agent resolves these from shared memory.
export const paraphrases = [
  { text: "Webhooks from the payment provider are rejected with invalid signature since yesterday's secret change, payments not confirmed", fixKey: "webhook-dual-secret" },
  { text: "Customers charged twice when they tap pay again on a slow connection, two orders created", fixKey: "checkout-idempotency" },
  { text: "App shows certificate error connecting to api host, browser site is fine", fixKey: "tls-wildcard-renewal" },
  { text: "Signature verification failing on payment callbacks after credential rotation", fixKey: "webhook-dual-secret" },
  { text: "Duplicate order records appear whenever checkout request is retried", fixKey: "checkout-idempotency" },
  { text: "Users stuck bouncing between login and callback since domain migration", fixKey: "oauth-cookie-domain" },
  { text: "Uploading big photos returns 413 from proxy, small files work fine", fixKey: "upload-proxy-limit" },
  { text: "Nightly job ran two times after deployment and sent invoices twice", fixKey: "cron-distributed-lock" },
  { text: "OAuth sign-in loops forever after we changed the site domain", fixKey: "oauth-cookie-domain" },
  { text: "Cron scheduler double execution during rolling release", fixKey: "cron-distributed-lock" },
];

// Extended held-out set (v2): 36 paraphrases + 12 near-miss negatives,
// written independently of the seed symptoms to reduce circularity.
export const paraphrasesV2 = [
  ["Payment callback signature check keeps failing after we changed the webhook secret", "webhook-dual-secret"],
  ["Stripe webhook events rejected, signature mismatch since credential rotation", "webhook-dual-secret"],
  ["Orders stay unpaid because webhook signature verification fails after secret update", "webhook-dual-secret"],
  ["Callback from payment gateway invalid signature after rotating keys", "webhook-dual-secret"],
  ["Webhook secret rotated yesterday, now every signature is rejected", "webhook-dual-secret"],
  ["Payment notifications failing signature validation since the secret change", "webhook-dual-secret"],
  ["Double charge when customer retries checkout on flaky network", "checkout-idempotency"],
  ["Same order created twice after payment retry", "checkout-idempotency"],
  ["Duplicate checkout orders from repeated submit clicks", "checkout-idempotency"],
  ["Customer charged two times for one cart after retrying", "checkout-idempotency"],
  ["Retry of order creation makes duplicate orders", "checkout-idempotency"],
  ["Checkout double orders when the request times out and client retries", "checkout-idempotency"],
  ["Certificate expired for api subdomain, app cannot connect", "tls-wildcard-renewal"],
  ["TLS error on api host, certificate validity ended", "tls-wildcard-renewal"],
  ["Mobile app certificate error, website certificate fine", "tls-wildcard-renewal"],
  ["API subdomain shows expired certificate warning", "tls-wildcard-renewal"],
  ["Https certificate for api expired overnight", "tls-wildcard-renewal"],
  ["Tls handshake fails certificate expired on api endpoint", "tls-wildcard-renewal"],
  ["Login loop after domain migration, callback bounces back", "oauth-cookie-domain"],
  ["OAuth redirect loops between sign-in and callback on new domain", "oauth-cookie-domain"],
  ["Users bouncing login callback login since host change", "oauth-cookie-domain"],
  ["Sign-in redirect loop after moving domain", "oauth-cookie-domain"],
  ["Callback redirect loop oauth after domain change", "oauth-cookie-domain"],
  ["Login page loops forever after domain switch", "oauth-cookie-domain"],
  ["Upload big file fails 413 proxy error", "upload-proxy-limit"],
  ["Large uploads rejected by proxy with 413", "upload-proxy-limit"],
  ["Uploading large video returns 413 before app", "upload-proxy-limit"],
  ["Big image upload 413 error small images ok", "upload-proxy-limit"],
  ["Proxy blocks large upload files 413", "upload-proxy-limit"],
  ["Upload fails for large attachments proxy limit", "upload-proxy-limit"],
  ["Cron job runs twice after deploy duplicate emails", "cron-distributed-lock"],
  ["Scheduled job double execution after rolling deploy", "cron-distributed-lock"],
  ["Nightly cron executed two times duplicate reports", "cron-distributed-lock"],
  ["Scheduler runs job twice during deployment", "cron-distributed-lock"],
  ["Duplicate cron execution after release, invoices twice", "cron-distributed-lock"],
  ["Job scheduled nightly ran double after deploy", "cron-distributed-lock"],
].map(([text, fixKey]) => ({ text, fixKey }));
export const negativesV2 = [
  "Payment page signature font looks wrong after rebrand",
  "Duplicate marketing emails sent to subscribers",
  "Login page slow on mobile after domain change",
  "Certificate design for course completion expired template",
  "Upload profile photo crop looks blurry",
  "Cron schedule documentation outdated for new team",
  "Webhook documentation example signature confusing",
  "Checkout page color contrast fails accessibility",
  "Order confirmation email delayed by an hour",
  "Api response slow during peak traffic",
  "Redirect marketing landing page to new campaign",
  "Scheduled maintenance banner shows twice on homepage",
];

// v3: paraphrases for the five added topics + extra near-miss negatives.
export const paraphrasesV3 = [
  ["Deleted items still show up, search index is hours behind", "search-index-lag"],
  ["Search lagging, stale results after product updates", "search-index-lag"],
  ["Index consumer died, search returns outdated listings", "search-index-lag"],
  ["Push alerts stopped after update, tokens invalidated", "push-token-refresh"],
  ["Mobile notifications not arriving, device token rejected", "push-token-refresh"],
  ["Push delivery collapsed since app release, token errors", "push-token-refresh"],
  ["Gateway memory leak from websocket subscriptions never cleaned", "websocket-subscription-cleanup"],
  ["Websocket connections leak memory until OOM kill", "websocket-subscription-cleanup"],
  ["Disconnected websocket clients leave subscriptions, memory grows", "websocket-subscription-cleanup"],
  ["Emails go to spam since IP change, SPF outdated", "email-spf-warmup"],
  ["Transactional mail junk folder after new sending IP", "email-spf-warmup"],
  ["Spam complaints up, DKIM and SPF missing new IP", "email-spf-warmup"],
  ["429 rate limit blocks real users during flash sale burst", "rate-limit-token-bucket"],
  ["Legitimate traffic throttled by limiter behind NAT", "rate-limit-token-bucket"],
  ["Rate limiter rejects burst traffic, abuse is low", "rate-limit-token-bucket"],
].map(([text, fixKey]) => ({ text, fixKey }));
export const negativesV3 = [
  "Search page design banner outdated for campaign",
  "Push notification template font looks blurry",
  "Websocket documentation example confusing for new team",
  "Email marketing campaign design color contrast",
  "Rate limit documentation page slow on mobile",
];
