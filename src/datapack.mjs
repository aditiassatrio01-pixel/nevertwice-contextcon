// Datapack: one governed context shared by every agent.
// Two backends with the same interface:
//  - LocalDatapack: zero-dependency in-memory/file store implementing the
//    Meko context model (conversations, private->shared memory, knowledge,
//    versioned artifacts, decision traces) so the demo runs anywhere.
//  - MekoDatapack: talks MCP (JSON-RPC tools/call) to a real Meko endpoint
//    when MEKO_MCP_URL + MEKO_API_KEY are set. Every local write is mirrored
//    to Meko; search delegates to Meko's context_search when reachable and
//    falls back to local scoring, recording which path served the answer.

import { createHash } from "node:crypto";
import { canonicalize } from "./semantic.mjs";

const STOP = new Set("the a an and or of to in is are was were for on with when after before it its this that from at by be as not no".split(" "));

export function tokenize(text) {
  return canonicalize(text).filter((w) => w.length > 2 && !STOP.has(w));
}
export function estimateTokens(text) {
  return Math.max(1, Math.ceil(String(text).length / 4));
}

// PII must never cross from a private memory into shared context.
const PII = [
  [/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, "[email]"],
  [/\b(?:\+?\d[\s-]?){10,15}\b/g, "[phone]"],
  [/\b(?:sk|mko_tkn|ghp|xox[bap])[-_][A-Za-z0-9_-]{8,}\b/g, "[secret]"],
  [/\b0x[a-fA-F0-9]{40}\b/g, "[wallet]"],
  [/\b\d{13,19}\b/g, "[card]"],
];
export function redact(text) {
  let out = String(text), hits = 0;
  for (const [re, rep] of PII) out = out.replace(re, () => { hits++; return rep; });
  return { text: out, redactions: hits };
}

let seq = 0;
const id = (p) => `${p}_${(++seq).toString(36)}${Date.now().toString(36).slice(-4)}`;

export class LocalDatapack {
  constructor() {
    this.conversations = [];   // verbatim turns, per agent
    this.memories = [];        // private -> shared, governed promotion
    this.knowledge = [];       // runbooks / docs, hybrid-searched
    this.artifacts = [];       // versioned outputs
    this.traces = [];          // decision traces: why, citing what
    this.backend = "local";
  }

  addConversation(agent, role, text) {
    const turn = { id: id("turn"), agent, role, text, at: new Date().toISOString() };
    this.conversations.push(turn);
    return turn;
  }

  addKnowledge(title, body, tags = []) {
    const doc = { id: id("kb"), title, body, tags };
    this.knowledge.push(doc);
    return doc;
  }

  addMemory({ agent, scope = "private", symptom, fix, fixKey, evidence = [], tags = [], signals = null }) {
    const mem = {
      id: id("mem"), agent, scope, symptom, fix, fixKey, evidence, tags, signals,
      verified: false, quarantined: false, uses: 0, successes: 0,
      createdAt: new Date().toISOString(),
    };
    this.memories.push(mem);
    return mem;
  }

  // Governance gate: private -> shared only with reviewer evidence, after
  // PII redaction, and never silently over a conflicting shared fix.
  promote(memoryId, { reviewer, evidence }) {
    const mem = this.memories.find((m) => m.id === memoryId);
    if (!mem) throw new Error("memory not found");
    if (!evidence?.length) throw new Error("promotion requires verification evidence");
    const conflict = this.memories.find((m) =>
      m.id !== mem.id && m.scope === "shared" && m.verified && !m.quarantined &&
      m.fixKey !== mem.fixKey && this.similarity(m.symptom, mem.symptom) > 0.55);
    const r1 = redact(mem.symptom), r2 = redact(mem.fix);
    mem.symptom = r1.text; mem.fix = r2.text;
    mem.redactions = r1.redactions + r2.redactions;
    mem.evidence = [...mem.evidence, ...evidence];
    mem.verified = true; mem.reviewedBy = reviewer;
    if (conflict) {
      mem.quarantined = true; mem.conflictsWith = conflict.id;
      return { memory: mem, promoted: false, conflict: conflict.id };
    }
    mem.scope = "shared";
    return { memory: mem, promoted: true, conflict: null };
  }

  addArtifact(name, body, agent) {
    const version = this.artifacts.filter((a) => a.name === name).length + 1;
    const art = { id: id("art"), name, version, body, agent, at: new Date().toISOString() };
    this.artifacts.push(art);
    return art;
  }

  addTrace(trace) {
    const t = { id: id("trace"), at: new Date().toISOString(), ...trace };
    this.traces.push(t);
    return t;
  }

  similarity(a, b) {
    const A = new Set(tokenize(a)), B = new Set(tokenize(b));
    if (!A.size || !B.size) return 0;
    let inter = 0;
    for (const w of A) if (B.has(w)) inter++;
    return inter / Math.sqrt(A.size * B.size);
  }

  // Relevance-scored retrieval over shared memory + knowledge.
  // Score = TF-IDF cosine, boosted for verified/shared, decayed by age,
  // quarantined memories excluded. Returns the slice plus a gap report:
  // what context is missing when nothing clears the bar.
  search(query, { limit = 3, threshold = 0.18 } = {}) {
    const docs = [
      ...this.memories.filter((m) => m.scope === "shared" && !m.quarantined)
        .map((m) => ({ kind: "memory", ref: m, text: `${m.symptom} ${m.fix} ${m.tags.join(" ")}` })),
      ...this.knowledge.map((k) => ({ kind: "knowledge", ref: k, text: `${k.title} ${k.body} ${k.tags.join(" ")}` })),
    ];
    const q = tokenize(query);
    const df = new Map();
    const docTokens = docs.map((d) => tokenize(d.text));
    for (const toks of docTokens) for (const w of new Set(toks)) df.set(w, (df.get(w) || 0) + 1);
    const idf = (w) => Math.log(1 + docs.length / (1 + (df.get(w) || 0)));

    const scored = docs.map((d, i) => {
      const toks = docTokens[i];
      const tf = new Map();
      for (const w of toks) tf.set(w, (tf.get(w) || 0) + 1);
      let dot = 0, norm = 0;
      for (const w of new Set(q)) dot += (tf.get(w) || 0) * idf(w) * idf(w);
      for (const [w, c] of tf) norm += (c * idf(w)) ** 2;
      let score = norm ? dot / Math.sqrt(norm) / Math.max(1, q.length ** 0.5) : 0;
      if (d.kind === "memory") {
        if (d.ref.verified) score *= 1.35;
        const ageDays = (Date.now() - Date.parse(d.ref.createdAt)) / 864e5;
        score *= Math.exp(-ageDays / 180); // staleness decay, ~6mo half-life-ish
        score *= 1 + Math.min(0.2, d.ref.successes * 0.02); // learning from reuse
      }
      return { kind: d.kind, ref: d.ref, score: Number(Math.min(1, score).toFixed(4)) };
    }).filter((s) => s.score > 0).sort((a, b) => b.score - a.score);

    const hits = scored.slice(0, limit);
    // Never let runbooks crowd out the best verified memory: reuse is
    // decided on memories, so the top memory always enters the slice.
    for (const m of scored.filter((s) => s.kind === "memory").slice(0, 3))
      if (!hits.includes(m)) hits.push(m);
    const top = hits[0]?.score ?? 0;
    const gaps = [];
    if (top < threshold) gaps.push("no verified shared memory clears the relevance bar");
    if (!hits.some((h) => h.kind === "memory")) gaps.push("no prior agent has solved a similar incident");
    if (!hits.some((h) => h.kind === "knowledge")) gaps.push("no runbook covers this symptom");
    const sliceTokens = hits.reduce((n, h) =>
      n + estimateTokens(h.kind === "memory" ? `${h.ref.symptom} ${h.ref.fix}` : `${h.ref.title} ${h.ref.body}`), 0);
    const baselineTokens = docs.reduce((n, d) => n + estimateTokens(d.text), 0);
    return { hits, topScore: top, gaps, sliceTokens, baselineTokens, servedBy: this.backend };
  }

  stats() {
    return {
      backend: this.backend,
      conversations: this.conversations.length,
      memories: this.memories.length,
      sharedMemories: this.memories.filter((m) => m.scope === "shared").length,
      quarantined: this.memories.filter((m) => m.quarantined).length,
      knowledge: this.knowledge.length,
      artifacts: this.artifacts.length,
      traces: this.traces.length,
    };
  }
}

// Real Meko over MCP streamable HTTP (docs.mekodata.ai/reference/mcp-server,
// verified 18 Dec 2026): endpoint https://mcp.mekodata.ai/mcp, Bearer API
// key (Settings > API Keys, mko_tkn_...), datapack_id on every call.
// Tool contracts used exactly as documented:
//  conversation_create{agent_id,session_id,datapack_id,title}
//  conversation_add_message{conversation_id,input,output,agent_id,seed,datapack_id}
//  memory_add{text,agent_id,metadata,datapack_id}
//  memory_promote{memory_ids,agent_id,datapack_id}  (private -> shared KB)
//  knowledgebase_upload_document{filename,size,content_hash,content_head_base64,datapack_id} -> presigned POST
//  artifact_put{filename,content_base64,content_type,agent_id,datapack_id}
//  context_search{query,agent_id,datapack_id,limit} -> memory/knowledge_base/conversation buckets
// Local state stays as the governed cache (promotion gate, quarantine,
// signal gate); Meko is the shared system of record every agent reads via
// context_search. Mirror failures are recorded, never swallowed: traces
// state which backend actually served the answer.
export class MekoDatapack extends LocalDatapack {
  constructor({ url = "https://mcp.mekodata.ai/mcp", apiKey, datapackId, fetchImpl = fetch } = {}) {
    super();
    this.backend = "meko";
    this.url = url; this.apiKey = apiKey; this.datapackId = datapackId;
    this.fetchImpl = fetchImpl;
    this.mirrorErrors = []; this.pending = []; this.mirrorEnabled = true;
    this.conversationsByAgent = new Map(); this.pendingUserTurn = new Map();
  }
  async callTool(name, args = {}) {
    const res = await this.fetchImpl(this.url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream",
        authorization: `Bearer ${this.apiKey}`, "user-agent": "nevertwice/0.2" },
      body: JSON.stringify({ jsonrpc: "2.0", id: ++seq, method: "tools/call",
        params: { name, arguments: { datapack_id: this.datapackId, ...args } } }),
    });
    if (!res.ok) throw new Error(`Meko MCP ${name} HTTP ${res.status}`);
    const raw = await res.text();
    // Streamable HTTP may answer JSON or SSE (data: lines).
    let payload;
    try { payload = JSON.parse(raw); }
    catch {
      const line = raw.split(/\r?\n/).filter((l) => l.startsWith("data:")).pop();
      if (!line) throw new Error(`Meko MCP ${name}: unparseable response`);
      payload = JSON.parse(line.slice(5).trim());
    }
    if (payload.error) throw new Error(`Meko MCP ${name}: ${payload.error.message || JSON.stringify(payload.error)}`);
    const result = payload.result ?? payload;
    if (result?.isError) throw new Error(`Meko MCP ${name}: ${result.content?.[0]?.text || "tool error"}`);
    // Unwrap MCP content envelope: [{type:"text",text:"{...json...}"}]
    const text = result?.content?.find?.((c) => c.type === "text")?.text;
    if (text) { try { return JSON.parse(text); } catch { return { text }; } }
    return result?.structuredContent ?? result;
  }
  mirror(label, fn) {
    if (!this.mirrorEnabled) return Promise.resolve();
    const p = Promise.resolve().then(fn).catch((e) => { this.mirrorErrors.push(`${label}: ${e.message}`); });
    this.pending.push(p); return p;
  }
  async flush() { await Promise.allSettled(this.pending); this.pending = []; return this.mirrorErrors; }
  ensureConversation(agent) {
    if (!this.conversationsByAgent.has(agent)) {
      this.conversationsByAgent.set(agent, this.callTool("conversation_create",
        { agent_id: agent, session_id: `nevertwice-${agent}`, title: `NeverTwice ${agent}` })
        .then((r) => r.conversation_id || r.id || r.conversation?.id));
    }
    return this.conversationsByAgent.get(agent);
  }
  addConversation(agent, role, text) {
    const t = super.addConversation(agent, role, text);
    if (role === "user") { this.pendingUserTurn.set(agent, text); return t; }
    const input = this.pendingUserTurn.get(agent) || "(incident)";
    this.mirror("conversation_add_message", async () => {
      const conversation_id = await this.ensureConversation(agent);
      await this.callTool("conversation_add_message",
        { conversation_id, input: redact(input).text, output: redact(text).text, agent_id: agent, seed: t.id });
    });
    return t;
  }
  addMemory(m) {
    const mem = super.addMemory(m);
    mem.remote = this.mirror("memory_add", async () => {
      const r = await this.callTool("memory_add", {
        text: redact(`Incident: ${m.symptom}\nVerified fix: ${m.fix}`).text,
        agent_id: m.agent,
        metadata: { fixKey: m.fixKey, scope: m.scope, signals: m.signals, app: "nevertwice" },
      });
      mem.remoteId = r.memory_id || r.id || r.memory?.id || r.memories?.[0]?.id;
      return mem.remoteId;
    });
    return mem;
  }
  addKnowledge(title, body, tags = []) {
    const k = super.addKnowledge(title, body, tags);
    this.mirror("knowledgebase_upload_document", async () => {
      const bytes = Buffer.from(`# ${title}\n\n${body}\n\nTags: ${tags.join(", ")}\n`, "utf8");
      const r = await this.callTool("knowledgebase_upload_document", {
        filename: `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`,
        size: bytes.length,
        content_hash: createHash("sha256").update(bytes).digest("hex"),
        content_head_base64: bytes.subarray(0, 3072).toString("base64"),
      });
      const url = r.upload_url || r.url || r.presigned_url;
      if (url && !r.already_uploaded) {
        const up = await this.fetchImpl(url, { method: "POST", body: bytes });
        if (!up.ok) throw new Error(`knowledge upload POST HTTP ${up.status}`);
      }
    });
    return k;
  }
  promote(id, opts) {
    const p = super.promote(id, opts);
    if (p.promoted) {
      // One-way private -> shared knowledge layer in Meko, only after the
      // local reviewer gate (evidence + PII redaction + conflict check).
      this.mirror("memory_promote", async () => {
        await p.memory.remote;
        if (!p.memory.remoteId) throw new Error("no remote memory id to promote");
        await this.callTool("memory_promote", { memory_ids: [p.memory.remoteId], agent_id: opts.reviewer });
      });
    }
    return p;
  }
  addArtifact(name, body, agent) {
    const a = super.addArtifact(name, body, agent);
    this.mirror("artifact_put", () => this.callTool("artifact_put", {
      filename: `${name.replace(/[^a-z0-9-]+/gi, "-")}-v${a.version}.md`,
      content_base64: Buffer.from(body, "utf8").toString("base64"),
      content_type: "text/markdown", agent_id: agent,
    }));
    return a;
  }
  addTrace(trace) {
    const t = super.addTrace(trace);
    this.mirror("memory_add(trace)", () => this.callTool("memory_add", {
      text: redact(`DECISION TRACE ${t.id}: incident "${trace.incident}" -> "${trace.answer}" ` +
        `(reused=${trace.reused} learned=${trace.learned} servedBy=${trace.servedBy} ` +
        `tokens slice=${trace.tokens?.slice} baseline=${trace.tokens?.baselineStuffAll})`).text,
      agent_id: "agent-auditor",
      metadata: { kind: "decision-trace", citations: trace.citations, app: "nevertwice" },
    }));
    return t;
  }
  // Retrieval delegates to Meko context_search (memory + knowledge_base +
  // conversation buckets in parallel); local governed scoring still decides
  // reuse so quarantine/signal gates cannot be bypassed by a remote hit.
  async searchAsync(query, opts = {}) {
    try {
      const remote = await this.callTool("context_search",
        { query, agent_id: opts.agent || "agent-triage", limit: opts.limit ?? 3 });
      const local = super.search(query, opts);
      const buckets = {
        memory: remote.memory ?? remote.memories ?? [],
        knowledge_base: remote.knowledge_base ?? remote.knowledgebase ?? [],
        conversation: remote.conversation ?? remote.conversations ?? [],
      };
      return { ...local, servedBy: "meko", remoteBuckets: buckets,
        remoteMatchQuality: remote.match_quality ?? null, remoteHint: remote.agent_hint ?? null };
    } catch (e) {
      this.mirrorErrors.push(`context_search: ${e.message}`);
      return { ...super.search(query, opts), servedBy: "local-fallback", remoteBuckets: null };
    }
  }
}

export function createDatapack(env = process.env) {
  if (env.MEKO_API_KEY) {
    return new MekoDatapack({ url: env.MEKO_MCP_URL || "https://mcp.mekodata.ai/mcp",
      apiKey: env.MEKO_API_KEY, datapackId: env.MEKO_DATAPACK_ID || "8b587652-1a3c-498e-83da-fffea4ae83c0" });
  }
  return new LocalDatapack();
}
