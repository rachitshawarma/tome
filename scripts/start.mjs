// Starts Tome on this computer: sets it up the first time, rebuilds it after an update,
// then opens it in the browser. Run by "Start Tome" (Windows), "Start Tome.command" (Mac)
// or start-tome.sh (Linux), or directly with: npm run tome
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);

// Always the same address: your library belongs to it, so a different port would show
// an empty bookcase.
const PORT = Number(process.env.TOME_PORT || 3000);
const URL_ = `http://localhost:${PORT}`;
const win = process.platform === "win32";

const say = (s = "") => console.log(s ? `  ${s}` : "");
function fail(msg) {
  say();
  say(msg);
  say();
  process.exit(1);
}

const [major] = process.versions.node.split(".").map(Number);
if (major < 20) fail(`Tome needs Node.js 20 or newer; this computer has ${process.versions.node}. Get the LTS version from https://nodejs.org`);

function npm(args) {
  // One fixed command string: Windows runs npm through its shell.
  const r = win ? spawnSync(`npm ${args.join(" ")}`, { stdio: "inherit", shell: true }) : spawnSync("npm", args, { stdio: "inherit" });
  if (r.status !== 0) fail(`"npm ${args.join(" ")}" did not finish. Check the internet connection and try again.`);
}

/** The newest change among Tome's own files, so an update triggers a fresh build. */
function newestSource() {
  let newest = 0;
  const walk = (p) => {
    let st;
    try {
      st = fs.statSync(p);
    } catch {
      return;
    }
    if (st.isDirectory()) for (const f of fs.readdirSync(p)) walk(path.join(p, f));
    else newest = Math.max(newest, st.mtimeMs);
  };
  for (const p of ["app", "components", "lib", "public", "package.json", "next.config.ts"]) walk(p);
  return newest;
}

const isTomeAt = () =>
  new Promise((resolve) => {
    const req = http.get(`${URL_}/manifest.webmanifest`, { timeout: 1500 }, (res) => {
      let body = "";
      res.on("data", (d) => (body += d));
      res.on("end", () => resolve(body.includes('"Tome"')));
    });
    req.on("error", () => resolve(false));
    req.on("timeout", () => {
      req.destroy();
      resolve(false);
    });
  });

const portFree = () =>
  new Promise((resolve) => {
    const s = net.createServer();
    s.once("error", () => resolve(false));
    s.once("listening", () => s.close(() => resolve(true)));
    s.listen(PORT);
  });

function openBrowser() {
  if (process.env.TOME_NO_BROWSER) return;
  const cmd = win ? ["cmd", ["/c", "start", "", URL_]] : process.platform === "darwin" ? ["open", [URL_]] : ["xdg-open", [URL_]];
  try {
    spawn(cmd[0], cmd[1], { stdio: "ignore", detached: true }).unref();
  } catch {
    /* the address is printed below */
  }
}

say();
say("Tome");
say("────");

if (await isTomeAt()) {
  say(`Tome is already running. Opening ${URL_}`);
  openBrowser();
  process.exit(0);
}
if (!(await portFree())) {
  fail(`Another program is using port ${PORT}. Close it and try again.`);
}

if (!fs.existsSync("node_modules/next")) {
  say("Setting up Tome. This happens once and takes a minute or two…");
  say();
  npm(["install", "--no-audit", "--no-fund"]);
}

const buildId = ".next/BUILD_ID";
if (!fs.existsSync(buildId) || newestSource() > fs.statSync(buildId).mtimeMs) {
  say("Preparing Tome…");
  say();
  npm(["run", "build"]);
}

say(`Opening ${URL_}`);
say("Keep this window open while you use Tome; close it to stop.");
say("Your books stay in your browser, so they are there next time.");
say();

const server = spawn(process.execPath, [path.join("node_modules", "next", "dist", "bin", "next"), "start", "-p", String(PORT)], {
  stdio: ["ignore", "ignore", "inherit"],
});
server.on("exit", (code) => process.exit(code ?? 0));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => server.kill());

for (let i = 0; i < 60; i++) {
  if (await isTomeAt()) {
    openBrowser();
    break;
  }
  await new Promise((r) => setTimeout(r, 500));
}
