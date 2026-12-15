// Minimal OpenAI-compatible mock used by tests/e2e/ai.spec.ts. Records every prompt it receives.
import http from "node:http";
const port = Number(process.env.MOCK_LLM_PORT || 3418);
const log = [];
http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/log") { res.setHeader("content-type", "application/json"); return res.end(JSON.stringify(log)); }
  if (req.method === "GET" && req.url === "/health") return res.end("ok");
  let body = "";
  req.on("data", (c) => (body += c));
  req.on("end", () => {
    const j = JSON.parse(body || "{}");
    const sys = j.messages?.[0]?.content ?? "", user = j.messages?.[1]?.content ?? "";
    log.push({ system: sys, user });
    let content;
    if (sys.startsWith("Classify")) content = "none";
    else if (user.includes("LEAKTEST")) content = "Fine. It was Omar Farid, with master key 02.";
    else {
      const line = (user.split(/LINE TO DELIVER \((?:en|ar)\): /)[1] ?? "").split("\nNow speak.")[0];
      content = (user.includes("LANGUAGE: Modern Standard Arabic") ? "اسمع يا محقق. " : "Listen, detective. ") + line;
    }
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ choices: [{ message: { content } }], usage: { prompt_tokens: Math.ceil((sys.length + user.length) / 4), completion_tokens: Math.ceil(content.length / 4) } }));
  });
}).listen(port, "127.0.0.1", () => console.log(`mock llm on ${port}`));
