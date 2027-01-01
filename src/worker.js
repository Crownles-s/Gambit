import {batch85} from "./batch85.js";
import { trainingMessage } from "./treeWorker.js";
import { gpuRoot } from "./gpu34.js";
import { evaluations } from "./evaluationCache.js";
import { treeSearch } from "./tree.js";
import { adapt } from "./stylePlay.js";
import { Chess } from "chess.js";
import { FastBoard } from "./fastBoard.js";
import { loadPolicy } from "./policy.js";
import { choose, replay } from "./engine.js";
import { SearchSession } from "./reuse71.js";
import { prefetchPolicy } from "./onnx72.js";

let weights, trained, profile;
const session = new SearchSession();
const speculation = new SearchSession();
let pendingPonder;
self.onmessage = async ({ data }) => {
  // Training instances identify themselves on their first message.
  if (typeof data.quietTraining === "boolean") {
    self.onmessage = trainingMessage;
    return trainingMessage({data});
  }
  clearTimeout(pendingPonder);
  if([512,2048,4096,8192].includes(data.cache) && evaluations.limit!==data.cache){
    evaluations.entries.clear();
    evaluations.limit=data.cache;
  }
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
      session.reset();
      speculation.reset();
      profile = data.profile;
      trained = null;
    }
    const game = data.fen ? new FastBoard(data.fen) : replay(moves, data.net?.search56 ? FastBoard : Chess,data.startFen);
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
    if (data.net) {
      const started = performance.now();
      const budget = level === "adaptive" ? Math.min(800, data.budget ?? 800) : (data.budget ?? 1600);
      const cached = data.net.search592 && evaluations.spatial(game);
      const accelerated = data.net.search85 && data.gpu && !data.branch && budget>=600 ? await batch85(game,Math.min(15,budget*.02)) : data.net.cnn72 && !data.net.hybrid80 && data.gpu && !data.branch && budget > 350 &&
        await prefetchPolicy(game, data.ort, data.net.tactics73, Math.min(40, budget*0.04));
      const neural =
        !accelerated && !cached && data.gpu !== false && data.net.distilled && !data.branch && data.budget > 300
          ? await gpuRoot(game, data.net.search592 ? Math.min(40, budget * 0.05) : 80)
          : undefined;
      const reuse = data.net.reuse71 && (!data.branch || data.net.search85) && level === "tree";
      if (!reuse) session.reset();
      const context = {
        session: reuse ? session : undefined,
        identity: reuse ? JSON.stringify([data.fen??data.startFen,data.branch,data.net, data.personality, signature]) : undefined,
        policy: adapt(policy, level === "adaptive" ? data.style : null,
          data.net.search592 ? data.personality : "balanced", data.net.search592),
      };
      // A different reply may still be in the main tree. Only replace it
      // with speculative work if the exact predicted line was played.
      if (reuse && speculation.follow(moves,context.identity))
        session.capture(speculation.root,speculation.line,context.identity);
      speculation.reset();
      const result = treeSearch(game, data.net, {
        ...context, line:moves, childScores:data.childScores,
        hints:data.hints, preferences:data.preferences,
        style: data.style,
        neural,
        branch: data.branch,
        onDepth: data.live && !data.branch ? info=>self.postMessage({id,info}) : undefined,
        simulations: data.simulations || (data.net.dual70
          ? Math.max(16, Math.min(2048, Math.floor(budget * 0.65)))
          : level === "adaptive" ? 100 : 220),
        ms: data.net.search592 ? Math.max(0, budget - (performance.now() - started)) : budget,
      });
      self.postMessage({
        id,
        move: result.move,
        hits: result.hits,
        tableHits: result.tableHits,
        visits: result.visits,
        reused: result.reused,
        simd: result.simd,
        tacticalNodes: result.tacticalNodes,
        depth: result.depth,
        consultations: result.consultations,
        counts: result.counts,
        refuted:result.refuted,
        mate:result.mate,
        mateIn: result.mateIn,
        ranking: result.ranking,
        normalize: !!data.net.search592,
        gpu: !!(neural || accelerated),
        offline: !policy,
      });
      const reply = reuse && data.ponder && !result.mate && session.prediction(result.move);
      if (reply) {
        // One bounded speculative continuation. Never emit a second move.
        pendingPonder = setTimeout(() => {
          try {
            game.move(result.move);
            game.move(reply);
            if (!game.isGameOver()) {
              speculation.capture(session.root,moves,context.identity);
              treeSearch(game, data.net, {
                ...context, session:speculation, line:[...moves,result.move,reply], simulations:96, ms:50,
              });
            }
          } catch { speculation.reset(); }
        }, 30);
      }
      return;
    }
    const legal = game.moves({ verbose: true });
    const known =
      (level !== "gentle" || data.corrected) &&
      legal.find((m) => m.lan === data.preferred);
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
