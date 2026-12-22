// Score the held-out games with the browser implementation and frozen weights.
import { readFileSync, writeFileSync } from "node:fs";
import { predictTree, validNet } from "../src/tree.js";
const [dir, output] = process.argv.slice(2);
const models = ["supervised", "after", "candidate"].map((stage) => {
  const net = JSON.parse(readFileSync(dir + "/" + stage + ".json"));
  if (!validNet(net)) throw Error("Invalid model");
  return { stage, net, correct: 0, ce: 0, se: 0 };
});
let n = 0;
for (let shard = 0; shard < 8; shard++) {
  const b = readFileSync(dir + "/sample-" + shard + ".bin");
  const rows = new Float32Array(b.buffer, b.byteOffset, b.length / 4);
  for (let i = 0; i < rows.length; i += 980) {
    if (rows[i] < 250000) continue;
    const x = Array.from(rows.subarray(i + 4, i + 20));
    const features = Array.from({ length: rows[i + 3] }, (_, j) =>
      Array.from(rows.subarray(i + 20 + 15 * j, i + 35 + 15 * j)),
    );
    for (const model of models) {
      const { logits, value } = predictTree(model.net, { x, features });
      const max = Math.max(...logits),
        chosen = rows[i + 2];
      model.correct += Number(logits.indexOf(max) === chosen);
      model.ce +=
        max -
        logits[chosen] +
        Math.log(logits.reduce((s, y) => s + Math.exp(y - max), 0));
      model.se += (value - rows[i + 1]) ** 2;
    }
    n++;
  }
}
const result = Object.fromEntries(
  models.map((m) => [
    m.stage,
    {
      positions: n,
      top1: m.correct / n,
      policy_ce: m.ce / n,
      value_mse: m.se / n,
    },
  ]),
);
console.log(result);
writeFileSync(output, JSON.stringify(result, null, 2) + "\n");
// Guard against exporting a browser model whose math differs from training.
const fit = JSON.parse(readFileSync(dir + "/residual.metrics.json"));
const selected = fit.epochs[fit.selected - 1];
if (n !== fit.validation_positions) throw Error("Validation count mismatch");
for (const key of ["top1", "policy_ce", "value_mse"]) {
  if (!(Math.abs(result.candidate[key] - selected[key]) < 0.0001))
    throw Error("PyTorch/browser mismatch for " + key);
}
