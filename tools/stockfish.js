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
  "ort/LICENSE",
  "ort/ThirdPartyNotices.txt",
  "pieces/LICENSE",
  "OPENINGS-LICENSE.txt",
  ...readdirSync("public/licenses").map((n) => "licenses/" + n),
];
const text =
  readFileSync("docs/CREDITS.md", "utf8") +
  "\n\n" +
  readdirSync("desktop/licenses")
    .filter(name=>name!=="Gambit-Credits.txt")
    .map(
      (n) =>
        "Desktop " + n + "\n" + readFileSync("desktop/licenses/" + n, "utf8"),
    )
    .join("\n\n") +
  "\n\n" +
  notices
    .map((n) => n + "\n" + readFileSync("public/" + n, "utf8"))
    .join("\n\n");
writeFileSync("public/notices.txt", text.replace(/\r\n/g, "\n"));
