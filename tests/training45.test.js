import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "chess.js";
import fit from "../docs/v45/fit.json" with { type: "json" };
import results from "../docs/v45/results.json" with { type: "json" };
import net from "../models/mcts-v4.5.json" with { type: "json" };
import base from "../models/mcts-v4.4.json" with { type: "json" };
import { validNet } from "../src/tree.js";
test("4.5 fits a separate valid network and records legal training traces", () => {
  assert.ok(validNet(net) && net.search44);
  assert.notDeepEqual(base.policy, net.policy);
  assert.notDeepEqual(base.value, net.value);
  assert.equal(net.games, base.games + fit.trace.length);
  assert.equal(net.extra45, fit.additional);
  for (const trace of fit.trace) {
    const b = new Chess();
    for (const move of trace.moves) b.move(move);
    assert.equal(b.isDraw(), trace.draw);
    assert.equal(b.isCheckmate() ? b.turn() : null, trace.lost);
  }
});
test("training comparison uses the same search, both colors and the recorded scores", () => {
  for (const row of [results.before, results.control, results.after]) {
    assert.equal(row.pairs.length * 2, results.games);
    assert.equal(row.wins + row.draws + row.losses, results.games);
    assert.equal(row.wins + row.draws / 2, row.points);
    assert.equal(
      row.pairs.reduce((s, x) => s + x, 0),
      row.points,
    );
  }
  const rating = (r) => 400 * Math.log10(r.points / (results.games - r.points));
  assert.ok(
    Math.abs(
      results.training.elo - (rating(results.after) - rating(results.control)),
    ) < 0.01,
  );
});
