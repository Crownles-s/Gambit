import { statSync, readFileSync } from "node:fs";
const file = "dist/Gambit.html";
const bytes = statSync(file).size;
if (bytes > 7 * 1024 * 1024)
  throw Error("Portable release exceeds its 7 MiB budget");
if (!readFileSync(file, "utf8").includes("window.gambitFiles="))
  throw Error("Portable assets are missing");
console.log("Portable bytes", bytes);
