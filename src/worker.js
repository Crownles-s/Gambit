import { loadPolicy } from "./policy.js";
import { choose, replay } from "./engine.js";

let weights;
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
    const game = replay(moves);
    const move = choose(game, policy, level, level === "deep" ? 1800 : 850);
    self.postMessage({ id, move: move?.lan, offline: !policy });
    if (!policy) weights = null;
  } catch (error) {
    self.postMessage({ id, error: error.message });
  }
};
