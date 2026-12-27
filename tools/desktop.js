import { verifyDesktop } from "./releaseAssets.js";
const bundled = verifyDesktop();
import { readFileSync, copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
copyFileSync("dist/Gambit.html", "desktop/Gambit.html");
for (const [platform, output] of [["windows", "Gambit-Windows-x64.exe"]]) {
  execFileSync(
    "go",
    [
      "build",
      "-trimpath",
      ...(platform === "windows" ? ["-ldflags=-H windowsgui"] : []),
      "-o",
      "../dist/" + output,
      ".",
    ],
    {
      cwd: "desktop",
      stdio: "inherit",
      env: {
        ...process.env,
        GOOS: platform,
        GOARCH: "amd64",
        CGO_ENABLED: "0",
        GOMAXPROCS: "2",
      },
    },
  );
}
copyFileSync("dist/Gambit-Windows-x64.exe", "dist/Gambit-Setup-x64.exe");

const standalone = readFileSync("dist/Gambit-Windows-x64.exe");
if (!standalone.includes(readFileSync("dist/Gambit.html")))
  throw Error("Gambit-Windows-x64.exe lacks the current Gambit.html");
for (const path of bundled)
  if (!standalone.includes(readFileSync(path)))
    throw Error("Windows build lacks " + path);
if (!standalone.equals(readFileSync("dist/Gambit-Setup-x64.exe")))
  throw Error("Gambit-Setup-x64.exe differs from standalone build");
