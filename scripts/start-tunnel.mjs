import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, readFile, rmdir, unlink, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const localOnly = process.argv.includes("--local-only");
const port = 8787;
const host = "127.0.0.1";
const localUrl = `http://${host}:${port}/`;
const statePath = ".wrangler/tunnel-state";
const wrangler = ["--import", "./scripts/sites-env.mjs", "./node_modules/wrangler/bin/wrangler.js"];
const env = { ...process.env };
const launchKey = randomBytes(32).toString("hex");

function run(args, onOutput) {
  return new Promise((resolve, reject) => {
    const activity = new AbortController();
    const child = spawn(process.execPath, args, {
      cwd: root,
      env,
      stdio: onOutput ? ["ignore", "pipe", "pipe"] : ["ignore", "inherit", "inherit"],
      windowsHide: true,
    });
    let stopping = false;
    const input = process.stdin;
    const stop = () => {
      if (stopping || !child.pid || child.exitCode !== null || child.signalCode !== null) return;
      stopping = true;
      if (process.platform === "win32") {
        // Wrangler launches both workerd and cloudflared. Close the entire child tree.
        const cleanup = spawn("taskkill.exe", ["/PID", String(child.pid), "/T", "/F"], {
          stdio: "ignore",
          windowsHide: true,
        });
        cleanup.once("error", () => child.kill());
      } else {
        child.kill("SIGINT");
      }
    };
    const onKey = (chunk) => {
      if (chunk.includes(3)) stop();
    };
    const restoreInput = () => {
      activity.abort();
      process.off("SIGINT", stop);
      if (!input.isTTY) return;
      input.off("data", onKey);
      input.setRawMode(false);
      input.pause();
    };
    process.once("SIGINT", stop);
    if (input.isTTY) {
      input.setRawMode(true);
      input.on("data", onKey);
    }
    child.once("error", (error) => {
      restoreInput();
      reject(error);
    });
    child.once("close", (code) => {
      restoreInput();
      if (stopping) resolve(false);
      else if (code === 0) resolve(true);
      else reject(new Error(`命令未完成（退出码 ${code ?? "未知"}）。请查看上面的日志。`));
    });
    if (!onOutput) return;
    for (const stream of [child.stdout, child.stderr]) {
      createInterface({ input: stream }).on("line", (line) => onOutput(line, activity.signal));
    }
  });
}

function checkPort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", (error) => reject(error.code === "EADDRINUSE"
      ? new Error(`端口 ${port} 已被占用。请先关闭之前的游戏或隧道窗口。`)
      : error));
    probe.listen(port, host, () => probe.close(resolve));
  });
}

async function waitForGame(url, maxWait, signal) {
  const deadline = Date.now() + maxWait;
  while (!signal.aborted && Date.now() < deadline) {
    const timeout = Math.min(4000, deadline - Date.now());
    try {
      const response = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.any([signal, AbortSignal.timeout(Math.max(1, timeout))]),
      });
      if (response.ok && response.headers.get("content-type")?.includes("text/html")) {
        if ((await response.text()).includes('id="entry-account"')) return true;
      } else {
        await response.body?.cancel();
      }
    } catch {
      // The local worker or Cloudflare route may still be starting.
    }
    if (signal.aborted || Date.now() >= deadline) break;
    try {
      await delay(1200, undefined, { signal });
    } catch {
      break;
    }
  }
  return false;
}

function openLocalGame() {
  if (process.platform !== "win32" || process.argv.includes("--no-open")) return;
  const browser = spawn("rundll32.exe", ["url.dll,FileProtocolHandler", localUrl], {
    windowsHide: true,
    detached: true,
    stdio: "ignore",
  });
  browser.once("error", () => console.log(`浏览器未自动打开，请手动访问 ${localUrl}`));
  browser.unref();
}

let checkingLocal = false;
async function registerTunnel(url, signal) {
  const endpoint = new URL("/api/tunnel-invite", localUrl);
  const response = await fetch(endpoint, {
    method: "POST",
    redirect: "error",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${launchKey}` },
    body: JSON.stringify({ origin: new URL(url).origin }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
  });
  if (!response.ok) throw new Error(`房间链接登记失败（HTTP ${response.status}）`);
  await response.body?.cancel();
}

async function publishTunnel(url, signal) {
  let first = true;
  while (!signal.aborted) {
    const ready = await waitForGame(url, first ? 35000 : 5000, signal);
    if (signal.aborted) return;
    if (ready) {
      try {
        await registerTunnel(url, signal);
        if (first) {
          console.log(`\n好友试玩链接（已验证）  ${url}\n房间内现在可以复制邀请链接。保持此窗口开启，按 Ctrl+C 结束。\n`);
          first = false;
        }
      } catch (error) {
        if (!signal.aborted) console.log(error.message);
      }
    } else if (first) {
      console.log(`\n暂未验证好友链接。你可以继续从本机地址玩 ${localUrl}\n临时地址（未验证）  ${url}\n`);
    }
    try { await delay(ready && !first ? 30000 : 8000, undefined, { signal }); }
    catch { return; }
  }
}

function startCloudflared(serverSignal) {
  const tunnel = spawn(env.CLOUDFLARED_PATH || "cloudflared", [
    "tunnel", "--no-autoupdate", "--protocol", "http2", "--url", localUrl,
  ], { env, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
  const activity = new AbortController();
  const stop = () => { activity.abort(); tunnel.kill(); };
  serverSignal.addEventListener("abort", stop, { once: true });
  let announced = false;
  for (const stream of [tunnel.stdout, tunnel.stderr]) {
    createInterface({ input: stream }).on("line", (line) => {
      const randomUrl = line.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/);
      if (randomUrl && !announced) {
        announced = true;
        console.log("Cloudflare 已分配临时地址，正在确认好友能通过它打开游戏…");
        void publishTunnel(randomUrl[0], activity.signal);
      } else if (!randomUrl && /\b(ERR|WRN)\b/.test(line)) console.log(line);
    });
  }
  tunnel.once("error", error => console.log(`Cloudflare 隧道启动失败：${error.message}`));
  tunnel.once("close", () => {
    activity.abort();
    serverSignal.removeEventListener("abort", stop);
    if (!serverSignal.aborted) console.log("Cloudflare 隧道已停止。本机游戏仍可使用，重新启动可申请新的好友链接。");
  });
}

function handleServerOutput(line, signal) {
  const message = line.replace(/\u001b\[[0-?]*[ -/]*[@-~]/g, "");
  console.log(line);
  if (checkingLocal || !message.includes(`Ready on http://${host}:${port}`)) return;
  checkingLocal = true;
  void waitForGame(localUrl, 10000, signal).then((ready) => {
    if (signal.aborted) return;
    if (ready) {
      console.log(`\n本机游戏地址  ${localUrl}\n账号 admin  密码 admin123\n`);
      openLocalGame();
      if (!localOnly) startCloudflared(signal);
    } else {
      console.log("本机游戏未返回登录页，请查看窗口上方的 Wrangler 日志。");
    }
  });
}

async function main() {
  if (!existsSync(new URL("../node_modules/wrangler/bin/wrangler.js", import.meta.url))) {
    throw new Error("项目依赖未安装。请在项目根目录运行 pnpm install --frozen-lockfile 后重试。");
  }
  if (!localOnly) {
    const cloudflared = spawnSync(env.CLOUDFLARED_PATH || "cloudflared", ["--version"], {
      stdio: "ignore",
      windowsHide: true,
    });
    if (cloudflared.status !== 0) {
      throw new Error("找不到可用的 cloudflared。请安装后加入 PATH，或设置 CLOUDFLARED_PATH。");
    }
  }
  await checkPort();

  console.log("正在构建本地游戏…");
  if (!await run(["scripts/run-framework.mjs", "build"])) return;
  const source = JSON.parse(await readFile(new URL("../dist/server/wrangler.json", import.meta.url), "utf8"));
  const database = source.d1_databases.find((entry) => entry.binding === "DB");
  if (!database) throw new Error("构建缺少游戏数据库绑定 DB。");
  database.migrations_dir = "../../drizzle";
  source.main = "../../dist/server/index.js";
  source.assets.directory = "../../dist/client";
  await mkdir(new URL("../.wrangler/", import.meta.url), { recursive: true });
  const runDir = await mkdtemp(join(root, ".wrangler", "tunnel-run-"));
  const configPath = join(runDir, "wrangler.json");
  const secretsPath = join(runDir, ".dev.vars");
  try {
    await writeFile(configPath, JSON.stringify(source, null, 2));
    if (!localOnly) await writeFile(secretsPath, `ZILLIONAIRE_TUNNEL_KEY=${launchKey}\n`, { mode: 0o600 });
    console.log("正在初始化本地数据库…");
    if (!await run([...wrangler, "d1", "migrations", "apply", "DB", "--config", configPath,
      "--local", "--persist-to", statePath])) return;

    console.log(localOnly ? "正在启动本地游戏…" : "正在启动游戏并申请 Cloudflare 临时链接…");
    await run([...wrangler, "dev", "--config", configPath, "--local", "--persist-to", statePath,
      "--ip", host, "--port", String(port),
      "--inspector-port", "0"], handleServerOutput);
  } finally {
    await Promise.allSettled([unlink(secretsPath), unlink(configPath)]);
    await rmdir(runDir).catch(() => {});
  }
}

try {
  await main();
} catch (error) {
  console.error(`\n启动失败：${error.message}`);
  process.exitCode = 1;
}
