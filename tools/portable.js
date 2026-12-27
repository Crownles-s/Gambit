import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { extname } from "node:path";

const read = (path) => readFileSync("dist/" + path, "utf8");
const types = {
  ".mp3": "audio/mpeg",
  ".js": "text/javascript",
  ".wasm": "application/wasm",
  ".png": "image/png",
  ".bin": "application/octet-stream",
  ".json": "application/json",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
};
function embed(path) {
  const data = readFileSync("dist/" + path).toString("base64");
  return "data:" + types[extname(path)] + ";base64," + data;
}
const paths = [
  "audio/0.mp3", "audio/1.mp3",
  "openings.json",
  "policy.bin",
  "stockfish/stockfish-19-lite-single.js",
  "stockfish/stockfish-19-lite-single.wasm",
];
for (const folder of ["pieces", "scene"]) {
  for (const name of readdirSync("dist/" + folder)) {
    if (name.endsWith(".png")) paths.push(folder + "/" + name);
  }
}
const assets = Object.fromEntries(
  paths.map((path) => ["./" + path, embed(path)]),
);
let html = read("index.html");
html = html.replace(/<link rel="manifest"[^>]*>/, "");
const entry = html.match(
  /<script type="module"[^>]*src="\.\/(assets\/[^"]+\.js)"[^>]*><\/script>/,
);
const style = html.match(
  /<link rel="stylesheet"[^>]*href="\.\/(assets\/[^"]+\.css)"[^>]*>/,
);
const css = read(style[1]).replace(
  /url\(\.\/([^)]*\.woff2?)\)/g,
  (_, path) => "url(" + embed("assets/" + path) + ")",
);
const code = read(entry[1]).replace(/<\/script/gi, "<\\/script");
html = html
  .replace(
    entry[0],
    () =>
      '<script type="module">window.gambitFiles=' +
      JSON.stringify(assets) +
      ";\n" +
      code +
      "</script>",
  )
  .replace(style[0], () => "<style>" + css + "</style>")
  .replace(
    /(href|src)="(\.\/(?:pieces|scene)\/[^"]+\.png)"/g,
    (_, attribute, path) => attribute + '="' + assets[path] + '"',
  );
const text = read("notices.txt").replace(/<\/script/gi, "<\\/script");
html = html.replace(
  "</body>",
  () => '<script type="text/plain" id="licenses">' + text + "</script></body>",
);
import { verifyPortable } from "./releaseAssets.js";
verifyPortable(html);
writeFileSync("dist/Gambit.html", html);
import { createHash } from "node:crypto";
const revision = createHash("sha256")
  .update(html)
  .update(read("app.webmanifest"))
  .digest("hex")
  .slice(0, 16);
writeFileSync(
  "dist/offline.js",
  readFileSync("tools/offline.js", "utf8").replace("__REVISION__", revision),
);
