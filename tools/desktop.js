import { copyFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
copyFileSync("dist/Gambit.html", "desktop/Gambit.html");
for (const [platform, output] of [
  ["windows", "Gambit-Windows-x64.exe"],
  ["linux", "Gambit-Linux-x64"],
]) {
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
