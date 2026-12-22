import weights from "./treeWeights.json";
import TreeWorker from "./treeWorker.js?worker&inline";
import { validNet } from "./tree.js";
const el = (id) => document.getElementById(id);
export function treePanel(storage) {
  const saved = storage.read("tree");
  let model = validNet(saved) ? saved : weights,
    job;
  const run = el("treeTrain"),
    note = el("treeNote");
  function stop(msg = "") {
    job?.terminate();
    job = null;
    run.textContent = "Train one game";
    note.textContent = model.games + " self-play games · " + (msg || "Ready");
    el("treeReset").disabled = model === weights;
  }
  stop();
  run.onclick = () => {
    if (job) return stop("Stopped · unfinished game discarded");
    const worker = (job = new TreeWorker());
    run.textContent = "Stop";
    el("treeReset").disabled = true;
    worker.onmessage = ({ data }) => {
      if (job !== worker) return;
      if (!data.net) {
        note.textContent =
          "Playing · " + data.ply + " / 160 plies · " + data.san;
        return;
      }
      if (!validNet(data.net)) return stop("Update invalid");
      model = data.net;
      storage.write("tree", model);
      stop(
        data.result +
          (storage.read("tree")?.games === model.games
            ? " · saved"
            : " · session only"),
      );
    };
    worker.onerror = () => stop("Worker unavailable");
    worker.postMessage(model);
  };
  el("treeReset").onclick = () => {
    if (!confirm("Replace shared MCTS training with the bundled weights?"))
      return;
    model = weights;
    storage.write("tree", model);
    stop();
  };
  el("training").addEventListener("close", () => {
    if (job) stop("Stopped");
  });
  return () => model;
}
