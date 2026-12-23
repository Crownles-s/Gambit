import { createServer } from "node:http";
import { statSync, createReadStream, readdirSync } from "node:fs";
import { extname, resolve } from "node:path";
import { roomHandler } from "./rooms.js";

const dir = resolve("dist"),
  assets = new Map();
for (const file of readdirSync(dir, { recursive: true })) {
  const path = resolve(dir, file);
  if (statSync(path).isFile())
    assets.set("/" + file.replaceAll("\\", "/"), path);
}
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".wasm": "application/wasm",
  ".png": "image/png",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".txt": "text/plain",
};
const rooms = roomHandler();
const port = Number(process.env.PORT || 4173);
const host = process.env.HOST || "127.0.0.1";
createServer((req, res) => {
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Embedder-Policy", "require-corp");
  rooms(req, res, () => {
    const key = req.url.split("?")[0],
      file = assets.get(key === "/" ? "/index.html" : key);
    if (!file || !["HEAD", "GET"].includes(req.method)) {
      res.writeHead(404);
      return res.end();
    }
    res.setHeader(
      "Content-Type",
      types[extname(file)] || "application/octet-stream",
    );
    createReadStream(file)
      .on("error", () => res.destroy())
      .pipe(res);
  });
}).listen(port, host, () =>
  console.log("Gambit listening on http://" + host + ":" + port),
);
