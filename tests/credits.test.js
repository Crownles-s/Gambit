import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = (file) => readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const libraries = {
  "chess-js": "chess.js",
  fzstd: "fzstd",
  lucide: "lucide",
  stockfish: "stockfish",
  almendra: "@fontsource/almendra",
  "dm-sans": "@fontsource/dm-sans",
  "pirata-one": "@fontsource/pirata-one",
  "pixelify-sans": "@fontsource/pixelify-sans",
};

test("browser dependency notices match installed licenses and appear in credits", () => {
  const { dependencies } = JSON.parse(read("package.json"));
  assert.deepEqual(
    Object.values(libraries).sort(),
    Object.keys(dependencies).sort(),
  );
  const credits = read("docs/CREDITS.md");
  for (const [name, pkg] of Object.entries(libraries)) {
    const bundled = "public/licenses/" + name + ".txt";
    const source = pkg === "stockfish" ? "Copying.txt" : "LICENSE";
    assert.equal(
      read(bundled),
      read("node_modules/" + pkg + "/" + source),
      pkg,
    );
    assert.ok(credits.includes(bundled), bundled);
  }
  assert.equal(
    readdirSync("public/licenses").filter((n) => n.endsWith(".txt")).length,
    Object.keys(libraries).length,
  );
});
