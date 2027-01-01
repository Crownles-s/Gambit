import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { validNet } from "../src/tree.js";
import { validValue } from "../src/value56.js";
import { validHybrid } from "../src/neural60.js";
import { valid80 } from "../src/hybrid80.js";
import { valid65 } from "../src/neural65.js";
import { loadPolicy } from "../src/policy.js";

function check(path, validate) {
  try {
    const bytes = readFileSync(path);
    if (!bytes.length || !validate(bytes)) throw Error("invalid content");
    return bytes;
  } catch (error) {
    throw Error("Required asset " + path + " — " + error.message);
  }
}

export function verifyPortable(html) {
  const hybrid80=JSON.parse(check("models/hybrid80.json",bytes=>valid80(JSON.parse(bytes))));
  check("models/fusion80.json",bytes=>{
    const gate=JSON.parse(bytes);
    return gate.version===80 && gate.dataset===hybrid80.dataset &&
      gate.weights.length===24 && gate.weights.every(Number.isFinite);
  });
  check("models/hybrid60.json", bytes => validHybrid(JSON.parse(bytes)));
  check("models/hybrid65.json", bytes => valid65(JSON.parse(bytes)));
  for (const version of [72,73]) {
    check("models/policy"+version+".json", bytes => {
      const net = JSON.parse(bytes);
      return net.version === version && net["stem.weight"].length === 96*108 &&
        net["gate.weight"].length === 96*96 && net["head.weight"].length === 192;
    });
    check("public/ort/policy"+version+".onnx", bytes => bytes.includes("board") && bytes.includes("policy"));
  }
  check("models/check74.json", bytes => JSON.parse(bytes).length === 384);
  check("models/fusion76.json",bytes => {
    const gates = JSON.parse(bytes);
    return [76,77].every(i => gates[i].length === 5 && gates[i].every(Number.isFinite));
  });
  check("models/value77.json",bytes => {
    const net = JSON.parse(bytes);
    return net.version===77 && net.samples.train===1000000 &&
      net.embedding.length===768*512 && net.embedding.every(x => Number.isInteger(x) && Math.abs(x)<32768) &&
      [net.bias,net.head,net.context].every((v,i) => v.length===(i===2?7:512) && v.every(Number.isFinite));
  });
  check("models/value70.json", bytes => {
    const net = JSON.parse(bytes);
    return net.version === 70 && net.embedding.length === 768 * 512 &&
      net.embedding.every(n => Number.isInteger(n) && Math.abs(n) <= 32767) &&
      [net.bias, net.head, net.context].every((v,i) =>
        v.length === (i === 2 ? 7 : 512) && v.every(Number.isFinite));
  });
  check("models/auxiliary70.json", bytes => {
    const net = JSON.parse(bytes);
    return createHash("sha256").update(Buffer.from(net.data, "base64")).digest("hex") ===
      "37f18f62d772f3107e1d6aaca3898c130c3c86f2ab63e6555fbbca20635a899d";
  });
  check("models/value56.json", bytes => validValue(JSON.parse(bytes)));
  for (const file of ["src/treeWeights.json", "models/mcts-v4.5.json", "models/mcts-v5.0.json"])
    check(file, (bytes) => validNet(JSON.parse(bytes)));
  for (const file of [
    "models/spatial34.json",
    "models/openings34.json",
    "src/endingData.json",
    "src/bishops.json",
  ])
    check(file, (bytes) => Object.keys(JSON.parse(bytes)).length);
  const lite = "stockfish/stockfish-19-lite-single";
  for (const [file, validate] of [
    ["policy.bin", (bytes) => loadPolicy(Uint8Array.from(bytes).buffer)],
    ["openings.json", (bytes) => Object.keys(JSON.parse(bytes)).length],
    [lite + ".js", (bytes) => bytes.includes("Stockfish")],
    [lite + ".wasm", (bytes) => WebAssembly.validate(bytes)],
  ]) {
    check(
      "dist/" + file,
      (bytes) => validate(bytes) && html.includes(bytes.toString("base64")),
    );
  }
}

export function verifyDesktop() {
  verifyPortable(readFileSync("dist/Gambit.html", "utf8"));
  const files = ["desktop/probe/probe.exe"];
  check(
    "desktop/probe/probe.exe",
    (bytes) => bytes.toString("ascii", 0, 2) === "MZ",
  );
  const pieces = [..."QRBNP"];
  const names = [];
  for (const [i, a] of pieces.entries()) {
    names.push("K" + a + "vK");
    for (const b of pieces.slice(i))
      names.push("K" + a + b + "vK", "K" + a + "vK" + b);
  }
  for (const name of names)
    for (const [ext, magic] of [
      ["rtbw", "71e8235d"],
      ["rtbz", "d7660ca5"],
    ]) {
      const file = "desktop/tables/" + name + "." + ext;
      check(
        file,
        (bytes) =>
          bytes.toString("hex", 0, 4) === magic && bytes.length % 64 === 16,
      );
      files.push(file);
    }
  return files;
}
