import { Chess } from "chess.js";
import checks from "../models/check67.json" with { type: "json" };
import { asset } from "./assets.js";
import { loadPolicy } from "./policy.js";

// Score the same independent positions before and after applying Forge rows.
// A user-supplied PGN may overlap this sample, so this is a reference check.
export async function runTrial(rows, signal, notify) {
  const response = await fetch(asset("./policy.bin"), { signal });
  const weights = await response.arrayBuffer();
  const policies = [loadPolicy(weights), loadPolicy(weights)];
  policies[1].reset(rows);
  const count = 96;
  const hits = [0, 0],
    loss = [0, 0];
  for (let i = 0; i < count; i++) {
    if (i % 8 === 0) {
      notify("Checking " + i + " / " + count);
      await new Promise((resolve) => setTimeout(resolve, 1));
      if (signal.aborted) return notify("Stopped");
    }
    const [fen, move] = checks[i];
    const b = new Chess(fen),
      moves = b.moves({ verbose: true });
    const target = moves.findIndex((m) => m.lan === move);
    if (target < 0) throw Error("Missing reference move");
    for (const j of [0, 1]) {
      const logits = policies[j](b, moves);
      const high = Math.max(...logits);
      if (logits[target] === high) hits[j]++;
      loss[j] +=
        high -
        logits[target] +
        Math.log(logits.reduce((sum, x) => sum + Math.exp(x - high), 0));
    }
  }
  notify(
    count +
      " reference positions · original → trained · first choices " +
      hits.join(" → ") +
      " · policy loss (lower is better) " +
      loss.map((n) => (n / count).toFixed(3)).join(" → "),
  );
}
