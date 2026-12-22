import { loadPolicy } from "./policy.js";
import { streamGames, studyGame } from "./database.js";

self.onmessage = async ({ data: { files, url, prior } }) => {
  try {
    const response = await fetch(url);
    if (!response.ok) throw Error("Cannot load Jonathan’s model.");
    const policy = loadPolicy(await response.arrayBuffer());
    policy.reset(prior?.rows);
    let bytesRead = 0,
      learned = 0,
      skipped = 0,
      offset = 0,
      last = 0,
      saved = 0;
    let checkpoint = performance.now();
    const total = files.reduce((n, f) => n + f.size, 0);
    const errors = [];
    function update(file, bytes, done = false) {
      const now = performance.now();
      if (!done && now - last < 220) return;
      last = now;
      const message = {
        file,
        learned,
        skipped,
        bytes: offset + bytes,
        total,
        done,
        errors,
      };
      if (learned > saved && (done || !saved || now - checkpoint > 5000)) {
        message.profile = {
          games: (prior?.games || 0) + learned,
          rows: policy.snapshot(),
        };
        saved = learned;
        checkpoint = now;
      }
      self.postMessage(message);
    }
    const skip = () => skipped++;
    for (const file of files) {
      try {
        await streamGames(
          file,
          (moves, result, fen) => {
            try {
              if (studyGame(policy, moves, result, fen)) learned++;
              else skip();
            } catch {
              skip();
            }
            update(file.name, bytesRead);
          },
          skip,
          (bytes) => {
            bytesRead = bytes;
            update(file.name, bytes);
          },
        );
      } catch (e) {
        errors.push(file.name + " · " + e.message);
      }
      offset += file.size;
      bytesRead = 0;
    }
    update("", 0, true);
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
