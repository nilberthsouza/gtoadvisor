// Builds the engine at the commit pinned in engine.ref and puts it where the installer expects
// it: src-tauri/binaries/gtoadvisor-engine-<target triple>[.exe]. Tauri copies it next to the app
// executable, which is the first place the app looks for the engine (src-tauri/src/engine.rs).
//
// Usage: node scripts/prepare-engine.mjs [--dir <engine checkout>]
// Without --dir the pinned commit is cloned into .engine-cache/. With --dir that checkout is
// built as it is (for trying an engine change before pinning it); engine.ref is then ignored.

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, stdio: "inherit" });

const flag = process.argv.indexOf("--dir");
let dir;
if (flag > 0) {
  dir = resolve(process.argv[flag + 1] ?? "");
  if (!existsSync(join(dir, "Cargo.toml"))) throw new Error(`${dir} is not an engine checkout`);
} else {
  const ref = readFileSync(join(root, "engine.ref"), "utf8").trim();
  if (!/^[0-9a-f]{40}$/.test(ref)) throw new Error("engine.ref must hold a full commit hash");
  dir = join(root, ".engine-cache");
  if (!existsSync(join(dir, ".git"))) {
    mkdirSync(dir, { recursive: true });
    run("git", ["init", "-q"], dir);
    run("git", ["remote", "add", "origin", "https://github.com/nilberthsouza/gtoadvisor-engine.git"], dir);
  }
  run("git", ["fetch", "--depth", "1", "origin", ref], dir);
  run("git", ["checkout", "-q", "--detach", "FETCH_HEAD"], dir);
}

run("cargo", ["build", "--release", "--locked", "-p", "engine-cli"], dir);

const triple = /^host: (.+)$/m.exec(execFileSync("rustc", ["-vV"], { encoding: "utf8" }))?.[1];
if (!triple) throw new Error("cannot read the target triple from rustc -vV");
const ext = process.platform === "win32" ? ".exe" : "";
const out = join(root, "src-tauri", "binaries");
mkdirSync(out, { recursive: true });
const target = join(out, `gtoadvisor-engine-${triple}${ext}`);
copyFileSync(join(dir, "target", "release", `gtoadvisor-engine${ext}`), target);
console.log(`engine ready: ${target}`);
