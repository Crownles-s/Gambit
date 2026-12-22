import { loadPolicy } from "./policy.js";
import { streamGames, studyGame } from "./database.js";
import { observe, recordPoint } from "./forge.js";

let pause = false;
self.onmessage = async ({ data }) => {
  if (data.pause) {
    pause = true;
    return;
  }
  const { files, url, prior, run } = data;
  try {
    const response = await fetch(url);
    if (!response.ok) throw Error("Cannot load Jonathan’s model.");
    const policy = loadPolicy(await response.arrayBuffer());
    policy.reset(prior);
    let last = performance.now(),
      yieldAt = last,
      started = last,
      elapsed = run.ms;
    let offset = files.slice(0, run.index).reduce((s, f) => s + f.size, 0);
    const score = (logits, target) => observe(run, logits, target);
    function save(state) {
      const now = performance.now();
      run.ms = elapsed + now - started;
      last = now;
      recordPoint(run);
      self.postMessage({ state, run, rows: policy.snapshot() });
    }
    for (; run.index < files.length; run.index++) {
      const file = files[run.index];
      let scanned = 0;
      const skip = () => {
        run.skipped++;
      };
      function visit(moves, result, fen) {
        if (++scanned <= run.ordinal) return;
        run.ordinal = scanned;
        try {
          if (
            moves &&
            studyGame(policy, moves, result, fen, Math.random, score)
          )
            run.learned++;
          else skip();
        } catch {
          skip();
        }
        if (performance.now() - last > 1500) save("running");
      }
      try {
        await streamGames(
          file,
          visit,
          () => visit(),
          async (bytes) => {
            if (scanned >= run.ordinal) run.bytes = offset + bytes;
            const now = performance.now();
            if (now - yieldAt > 100) {
              await new Promise((resolve) => setTimeout(resolve, 0));
              yieldAt = performance.now();
            }
            if (pause) {
              save("paused");
              // The panel terminates this worker after recording the checkpoint.
              await new Promise(() => {});
            }
            if (now - last > 1500) save("running");
          },
        );
      } catch (e) {
        run.errors.push(file.name + " · " + e.message);
      }
      offset += file.size;
      run.ordinal = 0;
      run.bytes = offset;
    }
    save("complete");
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
