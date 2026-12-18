// Regenerates docs/screenshots/*.png: `npm run screenshots`.
/* global process, console, fetch, WebSocket, Buffer, setTimeout */
// Starts the Vite dev server, drives a headless Microsoft Edge over the DevTools protocol and
// shows the web interface with the desktop backend replaced by sample answers. The pictures are
// of the interface, not of the desktop window. Needs Edge (set EDGE_PATH if it is elsewhere).
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const out = join(root, "docs", "screenshots");
const PORT = 1422;
const DEBUG_PORT = 9333;
const edge =
  process.env.EDGE_PATH ??
  [
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  ].find(existsSync);
if (!edge) throw new Error("Microsoft Edge not found; set EDGE_PATH");

const sample = (id, name, patch) => ({
  id,
  name,
  origin: "user_created",
  classification: "custom_strategy",
  status: "completed",
  convergence: "unknown",
  isSample: true,
  gameType: "cash",
  tableSize: 6,
  stackBb: 100,
  rakePercent: 5,
  rakeCapBb: 3,
  openSizeBb: 2.5,
  preflopSizes: [8, 22],
  postflopSizes: [33, 75],
  coldCall: false,
  cashDrop: false,
  isFavorite: false,
  createdAt: "2026-12-01T00:00:00.000Z",
  ...patch,
});
const solutions = [
  sample("s1", "Sample: 6-max cash, 100 bb", { isFavorite: true }),
  sample("s2", "Sample: heads-up cash, 200 bb", { tableSize: 2, stackBb: 200, status: "draft" }),
  sample("s3", "Sample: 8-max tournament, 40 bb", {
    gameType: "mtt",
    tableSize: 8,
    stackBb: 40,
    rakePercent: 0,
    rakeCapBb: 0,
    openSizeBb: 2.2,
  }),
];

const drill = (id, name, description, tags, patch) => ({
  id,
  name,
  description,
  configuration: { version: 1, spot: "sample-btn-co-3bet", rng: "off", seed: null },
  tags,
  handsPlayed: 0,
  averageScore: null,
  ...patch,
});
const drills = [
  drill("d1", "Flop c-bets", "Sample drill: play the flop in position.", [
    { name: "flop", color: "green" },
    { name: "3-bet pot", color: "purple" },
  ], { handsPlayed: 24, averageScore: 0.81 }),
  drill("d2", "Repeatable deals", "Sample drill with a fixed seed.", [{ name: "flop", color: "green" }], {
    configuration: { version: 1, spot: "sample-btn-co-3bet", rng: "high", seed: 42 },
  }),
];

// Runs in the page before the app: the answers of the Rust commands.
const backend = `
localStorage.clear();
const solutions = ${JSON.stringify(solutions)};
const drills = ${JSON.stringify(drills)};
window.__TAURI_INTERNALS__ = {
  invoke: async (command) => {
    if (command === "database_status")
      return { path: "C:/data/gtoadvisor.db", schemaVersion: 5, integrityOk: true };
    if (command === "list_solutions") return solutions;
    if (command === "list_drills") return drills;
    if (command === "list_ranges" || command === "list_solver_runs") return [];
    if (command === "open_training_session") return null;
    if (command === "engine_locate")
      return location.search === "?engine" ? "C:/GTOAdvisor/gtoadvisor-engine.exe" : null;
    return undefined;
  },
};`;

// Helpers available to the scene scripts.
const helpers = `
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const all = (s) => [...document.querySelectorAll(s)];
const named = (e) => (e.getAttribute("aria-label") ?? e.textContent).trim();
const button = (re) => all("button").find((b) => re.test(named(b)));
const click = async (e) => { if (!e) throw new Error("element not found"); e.click(); await wait(); };
const section = (name) => click(all("nav button").find((b) => named(b) === name));
const cell = (hand) => all('[role="gridcell"]').find((c) => named(c).split(/[ ,:]/)[0] === hand);
const radio = (re) => all("input[type=radio]").find((i) => re.test(i.closest("label").textContent));
const box = (re) => all("input[type=checkbox]").find((i) => re.test(i.closest("label").textContent));
`;

const scenes = {
  study: `await section("Study"); await click(button(/^Raise 2.5$/)); await click(cell("K8s"));`,
  "study-flop": `await section("Study");
    const act = (group, name) => click(all('[aria-label="' + group + '"] button').find((b) => named(b) === name));
    await act("BTN", "Raise 2.5"); await act("SB", "Fold"); await act("BB", "Call");
    await click(button(/^Choose flop$/));
    for (const card of ["ace of spades", "jack of hearts", "nine of diamonds"])
      await click(all("dialog button").find((b) => named(b) === card));
    await click(button(/^Confirm$/));`,
  builder: `await section("Range Builder");
    for (const h of ["AA","KK","QQ","AKs","AQs","KQs","AKo","JJ","TT","AJs"]) await click(cell(h));
    await click(radio(/^Lock$/)); await click(cell("AA")); await click(cell("KK"));
    await click(box(/Spades/)); await click(box(/Hearts/));
    await click(cell("QQ")); await click(cell("T9s"));
    await click(box(/Spades/)); await click(box(/Hearts/));
    await click(radio(/^Paint/)); await click(button(/^Evaluate/));`,
  practice: `await section("Practice");`,
  "practice-result": `await section("Practice");
    for (let i = 0; i < 12; i++) {
      const group = document.querySelector('[aria-label="Your action"]');
      if (!group) break;
      await click(group.querySelector("button"));
    }`,
  compare: `await section("Study"); await click(button(/^My ranges$/));
    const select = all("select").find((s) => s.labels[0]?.textContent.startsWith("Compare with"));
    select.value = select.options[1].value;
    select.dispatchEvent(new Event("change", { bubbles: true })); await wait();`,
  solutions: `await section("Solutions");`,
  analyze: `await section("Analyze");`,
  drills: `await section("Drills");`,
  "starter-pack": `await click(all("summary").find((s) => /Edit spots/.test(s.textContent)));`,
};

const children = [];
const profile = mkdtempSync(join(tmpdir(), "gtoadvisor-shots-"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(what, attempt) {
  for (let i = 0; i < 100; i++) {
    const value = await attempt().catch(() => null);
    if (value) return value;
    await sleep(200);
  }
  throw new Error(`Timed out waiting for ${what}`);
}

try {
  children.push(
    spawn(
      process.execPath,
      [join(root, "node_modules/vite/bin/vite.js"), "--port", String(PORT), "--strictPort"],
      { cwd: root, stdio: "ignore" },
    ),
  );
  await until("the dev server", async () => (await fetch(`http://localhost:${PORT}`)).ok);
  children.push(
    spawn(
      edge,
      [
        "--headless=new",
        `--remote-debugging-port=${DEBUG_PORT}`,
        `--user-data-dir=${profile}`,
        "--no-first-run",
        "--hide-scrollbars",
        "about:blank",
      ],
      { stdio: "ignore" },
    ),
  );
  const page = await until("Edge", async () => {
    const targets = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json`)).json();
    return targets.find((t) => t.type === "page");
  });

  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });
  let id = 0;
  const pending = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    pending.get(message.id)?.(message);
    pending.delete(message.id);
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      pending.set(++id, (m) => (m.error ? reject(new Error(m.error.message)) : resolve(m.result)));
      socket.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? "page error");
    return result.value;
  };

  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1280,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: backend });
  mkdirSync(out, { recursive: true });
  const only = process.argv.slice(2);
  for (const [name, script] of Object.entries(scenes)) {
    if (only.length > 0 && !only.includes(name)) continue;
    await send("Page.navigate", {
      url: `http://localhost:${PORT}${name === "starter-pack" ? "/?engine" : ""}`,
    });
    await sleep(500);
    await until("the app", () => evaluate(`!!document.querySelector("nav button")`));
    await evaluate(`(async () => { ${helpers} ${script} await wait(400); })()`);
    const size = await evaluate(`Math.min(document.documentElement.scrollHeight, 1800)`);
    const { data } = await send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: true,
      clip: { x: 0, y: 0, width: 1280, height: Math.max(size, 900), scale: 1 },
    });
    writeFileSync(join(out, `${name}.png`), Buffer.from(data, "base64"));
    console.log(`docs/screenshots/${name}.png`);
  }
  socket.close();
} finally {
  for (const child of children) child.kill();
  await sleep(500);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
}
