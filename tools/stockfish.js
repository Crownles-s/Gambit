import { mkdirSync, copyFileSync } from "node:fs";
const dest = "public/stockfish";
mkdirSync(dest, { recursive: true });
for (const suffix of ["", "-single", "-lite-single"]) {
  for (const ext of ["js", "wasm"]) {
    const file = "stockfish-19" + suffix + "." + ext;
    copyFileSync("node_modules/stockfish/bin/" + file, dest + "/" + file);
  }
}
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
const notices = [
  "pieces/LICENSE",
  "OPENINGS-LICENSE.txt",
  ...readdirSync("public/licenses").map((n) => "licenses/" + n),
];
writeFileSync(
  "public/notices.txt",
  notices
    .map((n) => n + "\n" + readFileSync("public/" + n, "utf8"))
    .join("\n\n"),
);
