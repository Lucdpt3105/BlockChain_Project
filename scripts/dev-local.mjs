import { spawn, spawnSync } from "node:child_process";
import { existsSync, copyFileSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { createConnection } from "node:net";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const windows = process.platform === "win32";
const npm = windows ? "npm.cmd" : "npm";
const docker = "docker";
const owned = [];
let stopping = false;

function run(command, args, cwd = root) {
  const result = spawnSync(command, args, { cwd, stdio: "inherit", shell: windows });
  if (result.status !== 0) throw new Error(`${command} ${args.join(" ")} failed (${result.status ?? result.error?.message})`);
}

function start(label, command, args, cwd = root) {
  const child = spawn(command, args, { cwd, shell: windows, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  owned.push(child);
  for (const stream of [child.stdout, child.stderr]) {
    let pending = "";
    stream.on("data", (data) => {
      pending += data.toString();
      const lines = pending.split(/\r?\n/);
      pending = lines.pop();
      for (const line of lines) if (line.trim()) console.log(`[${label}] ${line}`);
    });
  }
  child.on("exit", (code) => { if (!stopping) console.error(`[${label}] exited (${code})`); });
  return child;
}

async function waitFor(name, check, seconds = 60) {
  for (let i = 0; i < seconds * 2; i++) {
    try { if (await check()) return; } catch { /* still starting */ }
    await delay(500);
  }
  throw new Error(`${name} did not become ready after ${seconds}s`);
}

async function httpOk(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(1500) });
  return response.ok;
}

function portInUse(port) {
  return new Promise((resolvePort) => {
    const socket = createConnection({ host: "127.0.0.1", port });
    socket.setTimeout(1000);
    socket.once("connect", () => { socket.destroy(); resolvePort(true); });
    socket.once("error", () => resolvePort(false));
    socket.once("timeout", () => { socket.destroy(); resolvePort(false); });
  });
}

async function rpcReady() {
  const response = await fetch("http://127.0.0.1:8545", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", method: "eth_chainId", params: [], id: 1 }),
    signal: AbortSignal.timeout(1500),
  });
  return (await response.json()).result === "0x7a69";
}

async function chainCode(address) {
  const response = await fetch("http://127.0.0.1:8545", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", method: "eth_getCode", params: [address, "latest"], id: 2 }),
    signal: AbortSignal.timeout(1500),
  });
  return (await response.json()).result;
}

function ensureEnv(dir, name = ".env") {
  const target = resolve(root, dir, name);
  if (!existsSync(target)) copyFileSync(resolve(root, dir, ".env.example"), target);
}

function stop() {
  if (stopping) return;
  stopping = true;
  for (const child of owned.reverse()) {
    if (!child.pid) continue;
    if (windows) spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else child.kill("SIGTERM");
  }
  console.log("Stopped local app processes. PostgreSQL container remains running.");
}

process.on("SIGINT", () => { stop(); process.exit(0); });
process.on("SIGTERM", () => { stop(); process.exit(0); });

try {
  const occupied = (await Promise.all([3000, 4002, 8000, 8080].map(async (port) => await portInUse(port) ? port : null))).filter(Boolean);
  if (occupied.length) throw new Error(`Ports ${occupied.join(", ")} are already in use. Stop existing frontend/backend/AI processes before running this launcher.`);
  for (const dir of ["client", "backend", "smart_contract"]) {
    if (!existsSync(resolve(root, dir, "node_modules"))) throw new Error(`Run npm install --package-lock=false in ${dir} first.`);
  }
  ensureEnv("backend");
  ensureEnv("client", ".env.local");
  ensureEnv("ai_service");
  run(docker, ["compose", "up", "-d", "postgres_db"]);
  await waitFor("PostgreSQL", () => spawnSync(docker, ["exec", "art_marketplace_postgres", "pg_isready", "-U", "postgres"], { stdio: "ignore" }).status === 0);

  let chainStarted = false;
  if (!(await rpcReady().catch(() => false))) {
    if (await portInUse(8545)) throw new Error("Port 8545 is occupied by a non-Hardhat service. Stop it before running this launcher.");
    start("chain", npm, ["run", "node", "--", "--hostname", "127.0.0.1"], resolve(root, "smart_contract"));
    await waitFor("Hardhat", rpcReady);
    chainStarted = true;
  } else console.log("[chain] Reusing Hardhat at 127.0.0.1:8545");

  run(npm, chainStarted ? ["run", "deploy:local", "--", "--reset"] : ["run", "deploy:local"], resolve(root, "smart_contract"));
  run(npm, ["run", "export:frontend"], resolve(root, "smart_contract"));
  for (const name of ["ArtNFT", "ArtMarketplace"]) {
    const address = JSON.parse(readFileSync(resolve(root, "client", "src", "contracts", `${name}.json`), "utf8")).address;
    if (!address || await chainCode(address) === "0x") throw new Error(`${name} is missing on the local chain. Redeploy contracts before continuing.`);
  }
  run("node", ["scripts/local-prisma.cjs", "db", "push", "--skip-generate"], resolve(root, "backend"));
  run(npm, ["run", "prisma:generate"], resolve(root, "backend"));
  run(npm, ["run", "build"], resolve(root, "backend"));

  const aiEnv = readFileSync(resolve(root, "ai_service", ".env"), "utf8");
  const modelName = /(?:^|\n)GGUF_FILE=(.+)/.exec(aiEnv)?.[1]?.trim() || "Qwen2.5-1.5B-Instruct-Q4_K_M.gguf";
  const customPath = /(?:^|\n)GGUF_PATH=(.+)/.exec(aiEnv)?.[1]?.trim();
  const modelPath = customPath ? resolve(root, "ai_service", customPath) : resolve(root, "ai_service", "models", modelName);
  const python = resolve(root, "ai_service", ".venv", windows ? "Scripts/python.exe" : "bin/python");
  const llamaAvailable = spawnSync(windows ? "where.exe" : "which", [windows ? "llama-server.exe" : "llama-server"], { stdio: "ignore" }).status === 0;
  if (existsSync(modelPath) && existsSync(python) && existsSync(resolve(root, "ai_service", "data/knowledge.faiss")) && llamaAvailable) {
    const llama = windows ? "llama-server.exe" : "llama-server";
    start("llama", llama, ["-m", modelPath, "--host", "127.0.0.1", "--port", "8080", "-c", "4096", "-n", "350"], resolve(root, "ai_service"));
    await waitFor("llama.cpp", () => httpOk("http://127.0.0.1:8080/health"), 120);
    start("ai", python, ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000"], resolve(root, "ai_service"));
    await waitFor("AI", async () => (await (await fetch("http://127.0.0.1:8000/health")).json()).status === "ok", 60);
  } else console.log(`[ai] Offline. Check GGUF model (${modelPath}), Python .venv, FAISS index, and llama-server. See ai_service/README.md.`);

  start("backend", npm, ["run", "dev:local"], resolve(root, "backend"));
  await waitFor("Backend", () => httpOk("http://127.0.0.1:4002/health"));
  start("client", npm, ["run", "dev"], resolve(root, "client"));
  await waitFor("Frontend", () => httpOk("http://127.0.0.1:3000"), 120);
  console.log("Open http://127.0.0.1:3000 — press Ctrl+C to stop app processes.");
} catch (error) {
  console.error(error.message);
  stop();
  process.exitCode = 1;
}
