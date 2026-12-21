import { mkdirSync, copyFileSync } from "node:fs";
const dest = "public/stockfish";
mkdirSync(dest, { recursive: true });
for (const suffix of ["", "-single", "-lite-single"]) {
  for (const ext of ["js", "wasm"]) {
    const file = "stockfish-19" + suffix + "." + ext;
    copyFileSync("node_modules/stockfish/bin/" + file, dest + "/" + file);
  }
}
