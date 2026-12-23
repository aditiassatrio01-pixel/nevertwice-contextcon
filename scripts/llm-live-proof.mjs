// Live LLM proof via the workspace OpenRouter connector helper (free
// models only). The helper holds the credential; this script never sees
// a key. It shims fetch() so the real llm-agent pipeline runs end to
// end against a live free model, then prints a transcript that can be
// pasted into LLM-LIVE.md / shown in the demo video.
import { execFileSync } from "node:child_process";
import { createDatapack } from "../src/datapack.mjs";
import { seedDatapack } from "../src/agents.mjs";
import { solveWithLlm } from "../src/llm-agent.mjs";

const HELPER = process.env.OPENROUTER_CHAT_HELPER ||
  `${process.env.HOME}/workspace/custom-connectors/custom.openrouter/bin/openrouter_chat.py`;
const MODEL = process.env.OPENROUTER_MODEL || "z-ai/glm-5.3:free";

function helperFetch(url, opts = {}) {
  const body = JSON.parse(opts.body || "{}");
  const system = body.messages?.find((m) => m.role === "system")?.content || "";
  const user = body.messages?.filter((m) => m.role !== "system")
    .map((m) => m.content).join("\n") || "";
  const out = execFileSync("python3",
    [HELPER, "chat", "--model", MODEL, "--system", system,
     "--prompt", user, "--max-tokens", "700", "--json"],
    { encoding: "utf8", timeout: 120000 });
  const parsed = JSON.parse(out);
  const text = parsed.text || parsed.content ||
    parsed.choices?.[0]?.message?.content || "";
  return Promise.resolve({
    ok: true, status: 200,
    json: async () => ({
      model: parsed.model || MODEL,
      choices: [{ message: { content: text } }],
      usage: parsed.usage || null,
    }),
    text: async () => text,
  });
}

const env = { OPENROUTER_API_KEY: "connector-helper", OPENROUTER_MODEL: MODEL };
const dp = seedDatapack(createDatapack({}));

const cases = [
  "checkout page throws 502 whenever the payment gateway times out, users see a blank screen",
  "nightly ETL job silently stopped writing rows after the schema migration, dashboards show stale data",
];
for (const text of cases) {
  const r = await solveWithLlm(dp, { text, env, fetchImpl: helperFetch });
  console.log(JSON.stringify({
    incident: text, reused: !!r.reused, learned: !!r.learned,
    llm: r.llm, llmText: r.llmText || null,
    resolution: (r.resolution || "").slice(0, 300),
  }, null, 2));
}
console.log("memories now:", dp.memories?.length ?? dp.getAll?.().length ?? "n/a");
