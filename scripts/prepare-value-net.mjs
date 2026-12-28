// Puts the value net (checkpoint v0.4) into src-tauri/value-net/, where the installer picks it up
// as a resource. The weights are not in git. They come from a poker-value-net checkout when there
// is one next to this repo (or --dir), and otherwise from the public v0.4-checkpoint release.
// Either way the file is checked against the checkpoint's sha256 before it is used.
//
// Usage: node scripts/prepare-value-net.mjs [--dir <poker-value-net checkout>]
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SHA256 = "9a73b13b93391195b5fff68b910ea354da0f950549fadc279389ed85ac872c17";
const BASE = "https://github.com/nilberthsouza/poker-value-net/releases/download/v0.4-checkpoint/";
const RAW = "https://raw.githubusercontent.com/nilberthsouza/poker-value-net/v0.4-checkpoint/checkpoints/v0.4/";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const flag = process.argv.indexOf("--dir");
const net = resolve(flag > 0 ? (process.argv[flag + 1] ?? "") : join(root, "..", "poker-value-net"));
const local = join(net, "export", "artifacts_p2_combo", "model.onnx");
const out = join(root, "src-tauri", "value-net");
mkdirSync(out, { recursive: true });

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

let model;
if (existsSync(local)) {
  model = readFileSync(local);
  console.log(`using ${local}`);
} else {
  if (flag > 0) throw new Error(`${local} not found`);
  console.log("no local poker-value-net checkout; downloading the v0.4-checkpoint release");
  model = await download(BASE + "model.onnx");
}
if (sha(model) !== SHA256) throw new Error(`model.onnx does not match checkpoint v0.4 (expected ${SHA256}, found ${sha(model)})`);

writeFileSync(join(out, "model.onnx"), model);
writeFileSync(join(out, "model.onnx.sha256"), `${SHA256}  model.onnx\n`);
const card = join(net, "checkpoints", "v0.4", "model_card.json");
if (existsSync(card)) copyFileSync(card, join(out, "model_card.json"));
else writeFileSync(join(out, "model_card.json"), await download(RAW + "model_card.json"));
console.log(`value net v0.4 ready: ${out} (sha256 ${SHA256.slice(0, 12)}…)`);
