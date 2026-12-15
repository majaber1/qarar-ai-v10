// Production start: serve the Next.js standalone build (copies static assets on first run).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sa = path.join(root, ".next", "standalone");
if (!fs.existsSync(path.join(sa, "server.js"))) {
  console.error("No standalone build found. Run `npm run build` first.");
  process.exit(1);
}
const dst = path.join(sa, ".next", "static");
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(path.join(root, ".next", "static"), dst, { recursive: true });
process.env.PORT ||= "3307";
process.env.HOSTNAME ||= "0.0.0.0";
process.env.DATABASE_PATH = path.resolve(root, process.env.DATABASE_PATH || "data/room307.db");
await import(path.join(sa, "server.js"));
