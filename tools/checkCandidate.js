import { readFileSync, statSync } from "node:fs";
import assert from "node:assert/strict";
const read = (file) => readFileSync(file, "utf8");
const { version } = JSON.parse(read("package.json"));
assert.match(version, /^\d+\.\d+\.\d+$/);
if (process.argv.includes("--tag"))
  assert.equal(
    process.env.GITHUB_REF_NAME,
    "v" + version,
    "Tag must match package version",
  );
const lock = JSON.parse(read("package-lock.json"));
assert.equal(lock.version, version);
assert.equal(lock.packages[""].version, version);
for (const [file, marker] of [
  ["desktop/main.go", 'var version = "' + version + '"'],
  ["pyproject.toml", 'version = "' + version + '"'],
  ["docs/DESKTOP.md", "# Gambit " + version],
  ["docs/SETUP.md", "# Set up Gambit " + version],
  ["README.md", "# Gambit " + version],
  ["index.html", 'id="edition">Gambit · ' + version + "<"],
  ["docs/RELEASE-" + version + ".md", "Gambit " + version],
])
  assert.ok(read(file).includes(marker), "Version mismatch in " + file);
for (const path of [
  "models/hybrid80.json",
  "models/fusion80.json",
  "models/value77.json",
  "public/openings.json",
  "public/policy.bin",
])
  assert.ok(statSync(path).size > 128, path);
// Deep checks require the installed chess.js dependency, but no dist directory.
if(process.argv.includes("--assets")){
  const {verifyModels,verifyNativeAssets}=await import("./releaseAssets.js");
  verifyModels();
  verifyNativeAssets();
  const {loadPolicy}=await import("../src/policy.js");
  assert.ok(loadPolicy(Uint8Array.from(readFileSync("public/policy.bin")).buffer));
  assert.ok(JSON.parse(read("public/openings.json")).length>0);
}
console.log("Gambit", version, "candidate checks passed");
