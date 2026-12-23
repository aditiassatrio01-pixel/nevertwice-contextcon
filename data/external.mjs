// External benchmark dataset: 26 REAL public incidents (postmortems),
// paraphrased in our own words — no postmortem text copied. Each incident
// becomes one verified shared memory (symptom + fix an agent learned).
// Held-out paraphrases are written as incoming tickets (symptom-first,
// different words) and negatives are operational near-misses: similar
// vocabulary, different root cause, where reusing any stored fix is wrong.
//
// Protocol / anti-tuning rules (23 Dec 2026):
//  - Incidents and sources fixed first, from public postmortems (URLs below).
//  - Mode A (primary, held-out): signals=null — no signal gate tuned to
//    the test set; isolates TF-IDF retrieval + threshold. Conservative
//    for false reuse (a signal gate can only block).
//  - Mode B (governed, upper bound): signal groups below authored from
//    each incident's root cause, as the solving agent would at learn time
//    in production (cf. seed.mjs history signals). Same-author caveat:
//    paraphrases already existed when these were written, so Mode B is
//    NOT blind — treat it as an upper bound, not held-out evidence.
//  - Paraphrases/negatives written before first run; failures are reported,
//    not edited away. Single-author caveat: paraphrases are not blind /
//    independent — the incidents and root causes are external, the ticket
//    wording is ours. That is weaker than a third-party labelled set and
//    stronger than the synthetic self-authored corpus in seed.mjs.
export const externalIncidents = [
  {
    id: "github-2018-mysql-partition",
    signals: [["partition","failover","primary","replica","region"],["inconsistent","stale","webhook","writes","metadata"]],
    date: "2018-10-21",
    source: "https://semicolony.dev/postmortems/github-2018-21h-outage",
    symptom: "Brief network partition between datacenters triggered automatic MySQL failover to another region; both regions accepted writes, data inconsistent and stale, webhooks and page builds paused for a day",
    fix: "Fence the isolated primary before promoting a replica, choose one write timeline as canonical, forward-replay the other side writes from binary logs, reconcile conflicts manually, then drain queued webhooks and jobs.",
    paraphrases: [
      "Pull requests show out of date inconsistent information and webhook deliveries are stuck since a short connectivity blip between sites",
      "Database primaries ended up in two regions after a 43 second network cut, each side took writes the other never saw",
      "Site metadata is stale, background jobs and hook events queueing up, replicas promoted while the original primary was still alive",
    ],
    negatives: [
      "Pull request page shows stale avatar images because the CDN cache is not invalidating",
      "MySQL replica lagging behind primary during a large schema migration, reads slightly stale",
    ],
  },
  {
    id: "cloudflare-2020-backbone-bgp",
    signals: [["bgp","backbone","router","routes"],["overloaded","attracted","traffic","dropped","saturated"]],
    date: "2020-07-17",
    source: "https://postmortem.io/incidents/cloudflare--2020-07-17--backbone-network-outage/",
    symptom: "Router configuration error leaked all BGP routes into the private backbone with higher preference, one city attracted traffic from everywhere, router overloaded, about half of network traffic dropped",
    fix: "Remove the overloaded router from the backbone, add maximum-prefix limits on backbone sessions, and lower local-preference so local routes win over leaked routes.",
    paraphrases: [
      "Traffic from many locations suddenly routed through a single city, that router saturated and sites in several countries unreachable",
      "Backbone congestion fix backfired: one location now advertises every route and attracts all traffic",
      "Network locations idle while one datacenter CPU is pegged handling traffic that should stay local, BGP preference wrong",
    ],
    negatives: [
      "Single router CPU high during a DDoS attack, traffic scrubbing engaged in one city",
      "BGP session flapping with one upstream provider causing brief route withdrawals",
    ],
  },
  {
    id: "cloudflare-2025-bot-feature-file",
    signals: [["feature","file","bot","proxy"],["doubled","5xx","panicked","crashing","oversized","duplicate"]],
    date: "2025-11-18",
    source: "https://sysdesign-wiki.pages.dev/sources/2025-11-18-cloudflare-outage-on-november-18-2025/",
    symptom: "Database permission change made a metadata query return duplicate rows, generated bot-management feature file doubled past a fixed size limit, core proxy panicked and returned 5xx errors worldwide, flickering every few minutes",
    fix: "Stop generating and propagating the bad feature file, insert a known-good file, restart the core proxy, validate internally generated config like user input, and add a global kill switch.",
    paraphrases: [
      "Websites behind the proxy return 5xx in waves every five minutes, bot scoring module crashing on an oversized generated config",
      "Feature file suddenly twice its normal size after a permissions migration, proxy worker thread dies on requests",
      "Intermittent global errors that heal then break again, duplicated rows in a machine learning feature list exceeding its cap",
    ],
    negatives: [
      "Bot management rules blocking legitimate crawlers after a ruleset update, no 5xx errors",
      "ClickHouse query slow after permission migration, dashboards timing out but traffic fine",
    ],
  },
  {
    id: "gitlab-2017-primary-deleted",
    signals: [["deleted","wiped","directory","primary","database"],["backup","backups","snapshot","lost","gone","dump"]],
    date: "2017-01-31",
    source: "https://dev.to/axrisi/rm-rf-on-the-wrong-server-how-gitlab-lost-its-production-database-4hif",
    symptom: "Engineer deleted the production PostgreSQL data directory on the primary instead of the replica while resyncing; all five backup and replication methods were broken or missing, restored from a six hour old manual snapshot",
    fix: "Restore from the manual snapshot, rebuild replication with WAL archiving, fix and monitor every backup path with restore drills, and guard destructive commands by host identity checks.",
    paraphrases: [
      "Primary database directory wiped by mistake during replica repair, backups turn out empty, hours of data lost",
      "Wrong server cleaned while rebuilding a lagging secondary, production data gone and snapshot is the only copy",
      "Database down after accidental deletion on the main host, nightly dumps had been failing silently",
    ],
    negatives: [
      "Replica disk full from WAL accumulation, replication paused but primary healthy",
      "Backup job slow and snapshot restore test taking longer than the maintenance window",
    ],
  },
  {
    id: "aws-s3-2017-capacity-removal",
    signals: [["capacity","servers","removed","removal","command"],["index","placement","storage","requests","uploads"]],
    date: "2017-02-28",
    source: "https://engineering-atlas.hogivano.dev/l/ps/case-aws-s3-2017/",
    symptom: "Mistyped input to a capacity removal command took far more servers than intended, including index and placement subsystems; object storage could not serve requests until both subsystems fully restarted",
    fix: "Remove capacity slowly with safeguards that refuse to go below each subsystem minimum, audit operational tools for blast-radius limits, and partition the index into smaller cells for faster restart.",
    paraphrases: [
      "Storage service stopped answering reads and uploads after an operator command removed too much capacity at once",
      "Index and placement tiers need a full restart because a playbook command took out their servers by mistake",
      "Object requests failing region-wide, metadata subsystem down after an incorrect server removal input",
    ],
    negatives: [
      "Object storage uploads slow for large multipart files in one region",
      "Billing subsystem progressing slowly, reports delayed but storage requests normal",
    ],
  },
  {
    id: "facebook-2021-bgp-dns",
    signals: [["bgp","dns","backbone","domains"],["unreachable","resolve","resolving","withdraw","withdrawn","disconnected"]],
    date: "2021-10-04",
    source: "https://semicolony.dev/postmortems/facebook-2021-bgp-withdrawal",
    symptom: "Routine backbone capacity audit command withdrew BGP advertisements, authoritative DNS servers unreachable, domains stopped resolving globally, internal recovery tools and badge readers depended on the same network",
    fix: "Physically access datacenters to re-advertise routes, add audit guardrails that block commands withdrawing DNS prefixes, and keep out-of-band recovery independent of production DNS.",
    paraphrases: [
      "Domains no longer resolve anywhere, DNS servers running but their routes vanished from the global table",
      "Backbone maintenance disconnected datacenters and name servers withdrew themselves, apps unreachable for hours",
      "Internal tools cannot be reached to roll back the network change because they depend on the same DNS that is down",
    ],
    negatives: [
      "DNS records propagated slowly after a planned domain migration, some resolvers stale",
      "Single datacenter backbone link down, traffic rerouted with higher latency but sites up",
    ],
  },
  {
    id: "cloudflare-2019-waf-regex",
    signals: [["waf","firewall","regex","rule"],["cpu","502","saturated","backtracking"]],
    date: "2019-07-02",
    source: "https://tuugu.dev/blog/cloudflare-regex-outage/",
    symptom: "New WAF rule contained a catastrophically backtracking regular expression deployed globally in seconds; CPU pinned at 100 percent on HTTP servers worldwide, customers saw 502 errors",
    fix: "Globally terminate the WAF component, restore the excessive-CPU guard removed in a refactor, profile rule cost in tests, use linear-time regex engines, and stage rule rollouts.",
    paraphrases: [
      "Every edge server CPU saturated minutes after a firewall rule deploy, sites returning 502 everywhere",
      "A pattern matching rule with nested wildcards is eating all processor time on requests",
      "Global 502 errors right after a security rule push, even in simulate mode the rule still executes",
    ],
    negatives: [
      "WAF rule false positives blocking checkout requests from one country",
      "CPU high on origin servers during a flash sale, edge cache hit ratio low",
    ],
  },
  {
    id: "atlassian-2022-site-deletion",
    signals: [["script","deleted","deletion","maintenance"],["sites","site","tenants","customers","workspace"]],
    date: "2022-04-05",
    source: "https://data.noblerworks.com/resources/postmortem-atlassian-site-deletion-2022/",
    symptom: "Maintenance script meant to remove a retired app was given site IDs instead of app IDs; deletion API accepted either kind and permanently deleted hundreds of whole customer sites, bulk restore took up to two weeks",
    fix: "Make deletion APIs type-check identifiers and require confirmation for bulk destructive runs, soft-delete by default, and build tested bulk restore before running mass deletions.",
    paraphrases: [
      "Cleanup script deleted entire customer tenants instead of one app because the identifier list was the wrong kind",
      "Hundreds of cloud sites gone in minutes, API accepted site identifiers where app identifiers were expected",
      "Customers locked out of their workspace after a maintenance job removed the whole site, backups exist but restore is one by one",
    ],
    negatives: [
      "Retired app still visible on some customer sites after the cleanup window",
      "Single customer site restore requested after an admin deleted a project by mistake",
    ],
  },
  {
    id: "fastly-2021-dormant-bug",
    signals: [["cdn","configuration","config","edge"],["errors","erroring","globally","worldwide","network"]],
    date: "2021-06-08",
    source: "https://upskill.trilochanprasad.com/incident-reader/07-fastly-2021/",
    symptom: "Dormant software bug deployed weeks earlier was triggered by a valid customer configuration change; most of the CDN network returned errors globally until the configuration was disabled",
    fix: "Disable the triggering configuration to mitigate, ship a permanent bug fix the same day, and improve QA and isolation so one customer config cannot error the whole network.",
    paraphrases: [
      "CDN returning errors for most sites worldwide after one customer pushed a valid settings change",
      "Edge network broke globally, trigger was a legitimate configuration change hitting a latent bug from an earlier deploy",
      "Content delivery points of presence erroring everywhere, disabling one customer config restores service",
    ],
    negatives: [
      "One customer site errors after their own invalid configuration change, other sites fine",
      "CDN cache hit ratio dropped after a deploy, origin load higher than usual",
    ],
  },
  {
    id: "crowdstrike-2024-channel-file",
    signals: [["sensor","content","update","channel"],["blue","crash","crashes","boot","windows"]],
    date: "2024-07-19",
    source: "https://www.crowdstrike.com/wp-content/uploads/2024/08/Executive-Summary_Root-Cause-Analysis_Channel-File-291.pdf",
    symptom: "Security sensor content update declared 21 input fields while code supplied 20; out-of-bounds memory read crashed Windows machines with blue screens and boot loops worldwide",
    fix: "Revert the faulty channel file, boot affected machines in safe mode and delete the file, add bounds checking and field-count validation, and stage content deployment.",
    paraphrases: [
      "Windows endpoints blue screen and boot loop after a security agent content update this morning",
      "Sensor reads past the end of its input array because the update expects one more field than the code provides",
      "Machines crash on startup after the latest detection content push, removing one file in safe mode fixes them",
    ],
    negatives: [
      "Security sensor high CPU on Windows laptops after a version upgrade, no crashes",
      "Content update delayed for some endpoints, detection rules a few hours behind",
    ],
  },
  {
    id: "datadog-2023-systemd-routes",
    signals: [["systemd","kubernetes","nodes","container","routes"],["offline","connectivity","vanished","flushed","notready","unreachable"]],
    date: "2023-03-08",
    source: "https://www.datadoghq.com/blog/2023-03-08-multiregion-infrastructure-connectivity-issue/",
    symptom: "Automatic systemd security update restarted systemd-networkd, which deleted container networking routes it did not own; tens of thousands of Kubernetes nodes went offline across regions in the same hour",
    fix: "Disable the faulty automatic upgrade trigger, set ManageForeignRoutingPolicyRules off, stagger OS updates by region with canaries, and replace nodes instead of patching in place.",
    paraphrases: [
      "Kubernetes nodes dropped off the network across regions after an OS security patch restarted the network daemon",
      "Container routes vanished on hosts after an unattended upgrade, pods unreachable, nodes NotReady everywhere",
      "Fleet-wide node connectivity loss in the same hour, routing rules installed by the CNI plugin were flushed",
    ],
    negatives: [
      "Single Kubernetes node NotReady after a kernel panic, pods rescheduled normally",
      "Systemd service failing to start on one host after a configuration typo",
    ],
  },
  {
    id: "slack-2021-transit-gateway",
    signals: [["transit","gateway","packet","web","chat"],["saturated","unavailable","loss","provisioning","autoscaler"]],
    date: "2021-01-04",
    source: "https://postmortem.io/incidents/slack--2021-01-04--aws-transit-gateway-overload/",
    symptom: "Cloud transit gateway did not scale fast enough for returning holiday traffic, packet loss saturated the web tier, autoscaling downscaled then provisioning 1200 servers hit file and quota limits",
    fix: "Manually increase transit gateway capacity, disable harmful downscaling during network degradation, raise provisioning file limits and quotas, and scale network hubs ahead of known traffic peaks.",
    paraphrases: [
      "Chat unavailable on the first workday after holidays, packet loss between services and web tier saturated",
      "Network hub between VPCs dropping packets under a traffic surge, adding servers fails on provisioning limits",
      "Message sending success falling, dashboards down too, autoscaler shrinking the fleet while threads wait on the network",
    ],
    negatives: [
      "Chat messages delayed in one workspace due to a large channel import",
      "Web tier CPU high during a product launch, autoscaling adding servers normally",
    ],
  },
  // --- Added 23 Dec 2026 (v6): 14 more incidents, paraphrases/negatives
  // written before first run of the expanded corpus, same protocol. ---
  {
    id: "knight-2012-dormant-code-flag",
    signals: [["deploy","deployment","flag","server","servers"],["orders","trading","trades","market","shares"]],
    date: "2012-08-01",
    source: "https://www.sec.gov/litigation/admin/2013/34-70694.pdf",
    symptom: "New trading code deployed to seven of eight servers reused an old feature flag that reactivated dormant test order-routing code; the one un-updated server masked the problem until market open flooded exchanges with erroneous orders for 45 minutes",
    fix: "Halt trading, verify every server runs the same build before open, retire reused flags and delete dormant code paths, and add automated order-rate kill switches with pre-open deployment checks.",
    paraphrases: [
      "Erroneous stock orders flooding exchanges minutes after market open, one server still on the old build",
      "Trading system sending millions of unintended orders because an old flag switched dead test code back on",
      "Deployment reached most hosts but not all, and the mixed fleet started routing orders nobody placed",
    ],
    negatives: [
      "Trading dashboard slow to load order history for one desk",
      "Feature flag rollout to a small percentage of users causing higher checkout errors",
    ],
  },
  {
    id: "aws-dynamodb-2015-metadata",
    signals: [["metadata","table","storage","database"],["throttling","errors","capacity","requests","saturated"]],
    date: "2015-09-20",
    source: "https://aws.amazon.com/message/5467D2/",
    symptom: "A metadata service for a managed NoSQL database hit a storage limit during a traffic spike; tables could not be created or scaled, request throttling spread to dependent cloud services for hours",
    fix: "Raise the metadata storage limit, add capacity headroom alarms, partition metadata so one service cannot block table management, and shed non-critical internal load during recovery.",
    paraphrases: [
      "Database tables cannot be created or resized, metadata tier saturated and requests throttled across services",
      "Managed table service erroring region-wide after its internal catalog ran out of room during a spike",
      "Applications getting throttling errors even under their provisioned capacity, table management stuck",
    ],
    negatives: [
      "Single database table throttling because one partition key is hot",
      "Table creation slow in a new region during a planned migration",
    ],
  },
  {
    id: "aws-kinesis-2020-thread-limit",
    signals: [["stream","streaming","threads","front","end"],["errors","failing","capacity","backlog","consumers"]],
    date: "2020-11-25",
    source: "https://aws.amazon.com/message/11201/",
    symptom: "A small addition of capacity to a streaming service front end exceeded an operating system thread limit on every server; the fleet failed health checks, streams errored and dependent services backed up for hours",
    fix: "Roll back the capacity addition, raise and monitor per-host thread limits, canary fleet changes on a few hosts, and make health-check failure drain gradually instead of fleet-wide.",
    paraphrases: [
      "Streaming front ends all failing health checks after a modest capacity add, records backing up",
      "Every host in the stream fleet hit an OS thread ceiling at once and consumers stopped receiving data",
      "Data ingestion erroring region-wide, small fleet change tipped servers over a process limit",
    ],
    negatives: [
      "One stream consumer lagging behind producers during a backfill",
      "Thread pool exhaustion in a single application server under load test",
    ],
  },
  {
    id: "azure-2018-cooling-lightning",
    signals: [["cooling","datacenter","power","temperature"],["offline","shutdown","storage","unavailable","servers"]],
    date: "2018-09-04",
    source: "https://azure.microsoft.com/en-us/blog/update-on-azure-storage-service-interruption/",
    symptom: "Lightning caused voltage sags at a datacenter, cooling systems shut down while servers kept running, temperatures rose until hardware powered off to protect itself and storage in the region went unavailable",
    fix: "Restore cooling before restarting compute, add thermal shutdown sequencing so load sheds before hardware trips, and replicate storage across regions with tested failover.",
    paraphrases: [
      "Datacenter overheating after storms knocked out cooling, servers shutting themselves down, storage offline",
      "Region unavailable because chillers stopped while machines kept generating heat until they tripped",
      "Temperature climbing in the hall after a power dip, hardware protecting itself by switching off",
    ],
    negatives: [
      "Single rack temperature warning after a fan failure, workloads migrated normally",
      "Planned datacenter power maintenance causing brief latency in one zone",
    ],
  },
  {
    id: "ovh-2021-datacenter-fire",
    signals: [["fire","datacenter","building","power"],["destroyed","offline","servers","lost","unreachable"]],
    date: "2021-03-10",
    source: "https://www.ovhcloud.com/en/newsroom/news/2021/strasbourg-incident/",
    symptom: "Fire destroyed one datacenter building and damaged a neighbouring one; power was cut to the whole campus, thousands of servers offline and some customer data permanently lost where no off-site backup existed",
    fix: "Rebuild capacity in other sites, restore from off-site backups, separate power feeds per building, and require geographically separate backups for hosted data.",
    paraphrases: [
      "Whole hosting campus unreachable after a building fire, power cut everywhere, some servers destroyed",
      "Customers data gone where backups lived in the same building that burned down",
      "Datacenter fire took neighbouring halls offline too because they share electrical supply",
    ],
    negatives: [
      "Smoke alarm test in one hall causing a brief evacuation, servers unaffected",
      "Single server disk failure, customer restored from backup within the hour",
    ],
  },
  {
    id: "rogers-2022-maintenance-routing",
    signals: [["maintenance","routing","network","core"],["offline","unreachable","mobile","internet","customers"]],
    date: "2022-07-08",
    source: "https://about.rogers.com/news-ideas/a-message-from-rogers-president-and-ceo-tony-staffieri/",
    symptom: "A maintenance update to core routing equipment deleted a routing filter, routers flooded each other with routes and the national mobile and internet network went offline for most of a day, including emergency calls",
    fix: "Restore the routing filter, stage core network changes with automatic rollback, separate management access from the production network, and peer with competitors for emergency roaming.",
    paraphrases: [
      "Mobile and home internet down nationwide after overnight core network maintenance, emergency calls failing",
      "Routers overwhelmed by a flood of routes after a filter was removed during an upgrade",
      "Carrier network unreachable all day, engineers locked out because management rides the same network",
    ],
    negatives: [
      "Mobile data slow in one city during a stadium event",
      "Planned overnight maintenance causing a brief routing flap in one province",
    ],
  },
  {
    id: "ba-2017-power-surge",
    signals: [["power","datacenter","surge","uninterruptible"],["flights","cancelled","systems","unavailable","passengers"]],
    date: "2017-05-27",
    source: "https://www.bbc.com/news/uk-40069865",
    symptom: "An engineer reconnected an uninterruptible power supply incorrectly, causing a power surge that damaged datacenter hardware; airline IT systems failed worldwide and hundreds of flights were cancelled over a holiday weekend",
    fix: "Restore power in controlled sequence, replace damaged hardware, test backup datacenter failover under load, and guard power reconnection with checklists and interlocks.",
    paraphrases: [
      "Airline systems down worldwide and flights cancelled after a datacenter power surge damaged hardware",
      "Backup power reconnected wrongly fried servers, check-in and crew systems unavailable for days",
      "Passengers stranded over a holiday weekend because one power event took out the airline IT estate",
    ],
    negatives: [
      "Flight check-in slow at one airport during a staff shortage",
      "Power flicker in an office building rebooted desktop machines, servers on UPS unaffected",
    ],
  },
  {
    id: "npm-leftpad-2016-unpublish",
    signals: [["package","unpublished","registry","dependency"],["builds","broken","failing","install","missing"]],
    date: "2016-03-22",
    source: "https://blog.npmjs.org/post/141577284765/kik-left-pad-and-npm",
    symptom: "A developer unpublished all their packages from the registry after a naming dispute; a tiny string-padding library vanished and builds of countless projects broke because a transitive dependency could no longer be installed",
    fix: "Restore the unpublished package, forbid unpublishing versions others depend on, mirror critical dependencies, and pin exact versions with a lockfile and private cache.",
    paraphrases: [
      "Builds failing everywhere because a tiny dependency package disappeared from the registry overnight",
      "Install step cannot find a small library that thousands of projects pull in transitively",
      "Author removed their packages after a dispute and the ecosystem broke within hours",
    ],
    negatives: [
      "One project build failing because its own lockfile pins a yanked beta version",
      "Package registry search slow during peak hours, installs working",
    ],
  },
  {
    id: "salesforce-2019-permission-script",
    signals: [["script","permissions","permission","database"],["access","users","data","modify","granted"]],
    date: "2019-05-17",
    source: "https://www.salesforce.com/blog/2019/05/service-disruption-update.html",
    symptom: "A database script meant to grant a narrow permission instead gave many users modify-all-data access across customer orgs; the provider had to block access to affected instances for many hours while permissions were repaired",
    fix: "Block affected instances, roll back the script, repair permissions org by org, and require staged, reviewed, least-privilege changes for permission scripts.",
    paraphrases: [
      "Users suddenly able to see and modify all data in their org after a maintenance script ran",
      "Provider locked customers out for hours because a script granted far broader access than intended",
      "Permission change gone wrong gave ordinary accounts admin-like rights across many tenants",
    ],
    negatives: [
      "One admin granted a sales team too much access and revoked it the same day",
      "Permission set deployment slow in a sandbox org, production unaffected",
    ],
  },
  {
    id: "dyn-2016-ddos-dns",
    signals: [["dns","ddos","attack","botnet"],["resolve","resolving","unreachable","sites","outage"]],
    date: "2016-10-21",
    source: "https://www.oracle.com/news/announcement/dyn-statement-2016-10-21.html",
    symptom: "A botnet of compromised cameras and recorders flooded a major DNS provider with attack traffic in three waves; popular sites could not be resolved across a continent even though the sites themselves were healthy",
    fix: "Filter attack traffic upstream, add anycast capacity and scrubbing, use multiple independent DNS providers, and raise record TTLs so resolvers cache through attacks.",
    paraphrases: [
      "Major websites unreachable because their DNS provider is being flooded by compromised cameras",
      "Names stop resolving in waves while the origin sites are fine, attack traffic saturating the provider",
      "Botnet of insecure devices knocked out name resolution for much of the internet for hours",
    ],
    negatives: [
      "One website slow under a small denial of service attempt, mitigation working",
      "DNS record typo made a single subdomain stop resolving after a change",
    ],
  },
  {
    id: "akamai-2021-dns-software",
    signals: [["dns","software","configuration","update"],["resolve","resolving","unreachable","sites","errors"]],
    date: "2021-07-22",
    source: "https://www.akamai.com/blog/2021/07/22/akamai-dns-service-incident",
    symptom: "A software configuration update to a DNS service contained a bug that made authoritative servers return errors; many large sites stopped resolving for about an hour until the update was rolled back",
    fix: "Roll back the DNS software update, canary configuration changes to a small anycast subset, and add automatic rollback on error-rate alarms.",
    paraphrases: [
      "Big sites failing to resolve after the DNS provider pushed a software update, rollback fixes it",
      "Authoritative name servers returning errors globally for an hour following a config change",
      "Websites unreachable though origins healthy, provider DNS bug introduced by an update",
    ],
    negatives: [
      "CDN cache purging slow after a large invalidation request",
      "One customer DNS zone misconfigured, only their domain affected",
    ],
  },
  {
    id: "roblox-2021-consul-contention",
    signals: [["consul","cluster","servers","load"],["offline","players","unavailable","contention","streaming"]],
    date: "2021-10-28",
    source: "https://blog.roblox.com/2022/01/returning-service-73-hour-outage/",
    symptom: "A game platform outage lasted three days after a streaming feature overloaded a service-discovery cluster; a pathological contention bug in its storage layer kept servers from recovering even as load was shed",
    fix: "Disable the streaming feature, rebuild the discovery cluster with more capacity, fix the storage contention path, and add load-shedding that protects core services first.",
    paraphrases: [
      "Game platform offline for days, service discovery cluster melting under a new streaming feature",
      "Players cannot join because backend servers cannot find each other, contention bug blocks recovery",
      "Shedding load is not helping, the coordination cluster itself is the bottleneck keeping everything down",
    ],
    negatives: [
      "Game servers lagging in one region during a popular event",
      "Streaming feature buffering for viewers on slow connections",
    ],
  },
  {
    id: "openai-2024-telemetry-kubernetes",
    signals: [["telemetry","kubernetes","cluster","metrics"],["api","unavailable","errors","offline","control"]],
    date: "2024-12-11",
    source: "https://openai.com/index/api-outage-postmortem/",
    symptom: "A new telemetry service deployed to many Kubernetes clusters overwhelmed the control plane with metrics load; API and chat services went unavailable for hours and recovery required scaling down clusters in a specific order",
    fix: "Roll back the telemetry deployment, cap metrics cardinality and rate per cluster, protect the control plane with resource quotas, and rehearse ordered cluster recovery.",
    paraphrases: [
      "API unavailable for hours after a metrics agent rollout saturated the cluster control plane",
      "Chat service down because observability tooling flooded Kubernetes with telemetry load",
      "Recovery stuck until clusters are scaled down in sequence, monitoring change caused the outage",
    ],
    negatives: [
      "Metrics dashboard delayed by a few minutes during a traffic peak",
      "One Kubernetes cluster node pool upgrading slowly, workloads rescheduled fine",
    ],
  },
  {
    id: "centurylink-2020-flowspec",
    signals: [["bgp","flowspec","routes","router"],["unreachable","traffic","outage","dropped","customers"]],
    date: "2020-08-30",
    source: "https://blog.cloudflare.com/analysis-of-the-august-30-2020-centurylink-level-3-outage/",
    symptom: "A misconfigured traffic-filtering rule propagated through BGP Flowspec and caused routers to drop traffic and withdraw routes; a large backbone provider suffered a multi-hour outage affecting many downstream networks",
    fix: "Withdraw the bad Flowspec rule, validate filtering rules before propagation, rate-limit route updates, and keep out-of-band access to core routers.",
    paraphrases: [
      "Backbone provider dropping traffic for hours after a filtering rule spread through routing updates",
      "Downstream networks unreachable because an upstream provider pushed a bad route filter everywhere",
      "Routers choking on a propagated traffic rule, customers across many ISPs offline",
    ],
    negatives: [
      "One upstream provider maintenance causing brief packet loss on a single path",
      "Traffic filtering rule blocking a small set of abusive addresses as intended",
    ],
  },
];
