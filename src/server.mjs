import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createDatapack } from "./datapack.mjs";
import { seedDatapack, solveIncidentAsync } from "./agents.mjs";
import { explainResolution } from "./llm.mjs";

const dp = seedDatapack(createDatapack(), { mirror: process.env.NEVERTWICE_SEED_REMOTE === "1" });
const port = process.env.PORT || 4173;
const json = (res, code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };

createServer(async (req, res) => {
  try {
    if (req.url === "/") {
      res.writeHead(200, { "content-type": "text/html" });
      return res.end(await readFile(new URL("../public/index.html", import.meta.url)));
    }
    if (req.url === "/api/state") return json(res, 200, {
      stats: { ...dp.stats(), mirrorErrors: dp.mirrorErrors ?? [] },
      memories: dp.memories.map(({ id, agent, scope, symptom, fix, verified, quarantined, uses, successes }) =>
        ({ id, agent, scope, symptom, fix, verified, quarantined, uses, successes })),
      traces: dp.traces.slice(-12).reverse(),
      artifacts: dp.artifacts.slice(-6).reverse(),
    });
    if (req.url === "/api/solve" && req.method === "POST") {
      let body = ""; for await (const c of req) body += c;
      const { text, agent } = JSON.parse(body || "{}");
      if (!text?.trim()) return json(res, 400, { error: "text required" });
      const r = await solveIncidentAsync(dp, { text, agent: agent || "agent-citra" });
      try { const e = await explainResolution({ incident: text, ...r }); r.llmText = e.text; r.llm = e.llm; }
      catch (err) { r.llmText = r.resolution; r.llm = null; r.llmError = err.message; }
      return json(res, 200, r);
    }
    json(res, 404, { error: "not found" });
  } catch (e) { json(res, 500, { error: e.message }); }
}).listen(port, () => console.log(`NeverTwice on http://localhost:${port} (datapack: ${dp.backend})`));
