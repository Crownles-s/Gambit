import { statSync, readFileSync } from "node:fs";
// The main thread and the inline workers carry independent neural weights.
const file = "dist/Gambit.html";
const bytes = statSync(file).size;
if (bytes > 64 * 1024 * 1024)
  throw Error("Portable release exceeds its 64 MiB budget");
if (!readFileSync(file, "utf8").includes("window.gambitFiles="))
  throw Error("Portable assets are missing");
console.log("Portable bytes", bytes);
