import { gpuRoot } from "./gpu34.js";
import { treeSearch } from "./tree.js";
import { adapt } from "./stylePlay.js";
import { Chess } from "chess.js";
import { loadPolicy } from "./policy.js";
import { choose, replay } from "./engine.js";

let weights, trained, profile;
self.onmessage = async ({ data }) => {
  const { moves, level, url, id } = data;
  try {
    weights ??= fetch(url, { signal: AbortSignal.timeout(8000) })
      .then((r) => {
        if (!r.ok) throw Error("Model download failed");
        return r.arrayBuffer();
      })
      .then(loadPolicy)
      .catch(() => null);
    const policy = await weights;
    if (data.profile !== undefined) {
      profile = data.profile;
      trained = null;
    }
    const game = replay(moves);
    const signature = JSON.stringify(data.examples);
    if (policy && trained !== signature) {
      policy.reset(profile?.rows);
      for (const lesson of data.examples) {
        try {
          const example = new Chess(lesson.fen + " 1");
          policy(example, example.moves({ verbose: true }), lesson.move);
        } catch {
          /* Ignore corrupted local examples. */
        }
      }
      trained = signature;
    }
    const legal = game.moves({ verbose: true });
    const known =
      (level !== "gentle" || data.corrected) &&
      legal.find((m) => m.lan === data.preferred);
    if (data.net) {
      const neural =
        data.net.distilled && !data.branch && data.budget > 300
          ? await gpuRoot(game)
          : undefined;
      const result = treeSearch(game, data.net, {
        policy: level === "adaptive" ? adapt(policy, data.style) : policy,
        style: data.style,
        neural,
        branch: data.branch,
        simulations: level === "adaptive" ? 100 : 220,
        ms:
          level === "adaptive"
            ? Math.min(800, data.budget ?? 800)
            : (data.budget ?? 1600),
      });
      self.postMessage({
        id,
        move: result.move,
        visits: result.visits,
        counts: result.counts,
        ranking: result.ranking,
        gpu: !!neural,
        offline: !policy,
      });
      return;
    }
    const move =
      legal.find((m) => m.san.endsWith("#")) ||
      known ||
      choose(game, policy, level, level === "deep" ? 1800 : 850);
    self.postMessage({ id, move: move?.lan, offline: !policy });
    if (!policy) {
      weights = null;
      trained = null;
    }
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
