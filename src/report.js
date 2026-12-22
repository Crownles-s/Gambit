import { LocalEngine } from "./stockfish.js";
import { evaluatePosition, grade, summarize, variation } from "./analysis.js";
import { replay } from "./engine.js";

const el = (id) => document.getElementById(id);
const report = el("report");
let active,
  lastGame,
  positions = [];
const element = (tag, label) => {
  const node = document.createElement(tag);
  node.textContent = label;
  return node;
};
function stats(id, name, rows, side) {
  const { count, band, loss, errors, total } = summarize(rows, side);
  el(id).replaceChildren(
    element("b", name + " · " + (side === "w" ? "White" : "Black")),
    element("strong", band ? "Est. Elo " + band : count + " / 8 out of book"),
    element(
      "small",
      total
        ? "Avg. loss " +
            loss.toFixed(1) +
            " · " +
            errors +
            (errors === 1 ? " major error" : " major errors")
        : "Awaiting moves",
    ),
  );
}
function stop() {
  active?.close();
  active = null;
}
report.addEventListener("close", stop);

export async function showReport(
  game,
  side,
  startPly,
  study,
  learn,
  bookPly = 0,
) {
  stop();
  const moves = game.history({ verbose: true });
  const entries = [];
  const key = moves.map((m) => m.lan).join(" ");
  if (key !== lastGame) {
    positions = [];
    lastGame = key;
  }
  const progress = el("reviewProgress"),
    status = el("reviewStatus");
  progress.max = Math.max(1, moves.length - startPly);
  progress.value = 0;
  const table = el("scores"),
    graph = el("graph");
  table.replaceChildren();
  graph.replaceChildren();
  const refresh = () => {
    stats("youStats", "You", entries, side);
    stats("botStats", "Jonathan", entries, side === "w" ? "b" : "w");
  };
  refresh();
  report.showModal();
  report.scrollTop = 0;
  if (moves.length <= startPly) {
    status.textContent = "Play a move after the opening to begin analysis.";
    return;
  }
  status.textContent = "Preparing Stockfish 19 Lite…";
  const engine = (active = new LocalEngine(true));
  try {
    const board = replay(moves.slice(0, startPly).map((m) => m.lan));
    let initialized = false;
    for (let i = startPly; i <= moves.length; i++) {
      if (active !== engine || !report.open) return;
      if (!positions[i]) {
        const terminal = board.isGameOver();
        if (!terminal && !initialized) {
          await engine.init();
          if (active !== engine) return;
          initialized = true;
        }
        const result = terminal
          ? null
          : await engine.search(board, { nodes: 12000, fresh: true });
        if (active !== engine || !report.open) return;
        positions[i] = {
          ...evaluatePosition(board, result),
          move: result?.move,
          line: result ? variation(board, result.variation) : [],
          forced: !terminal && board.moves().length === 1,
        };
        if (result) learn(board, result);
      }
      if (i > startPly) {
        const before = positions[i - 1],
          after = positions[i],
          played = moves[i - 1];
        const row = {
          ...grade(before, after, played, before.forced),
          color: played.color,
          book: i <= bookPly,
        };
        entries.push(row);
        const num = Math.ceil(i / 2) + (played.color === "w" ? "." : "…");
        const button = element("button", "");
        button.className = "reportRow";
        button.dataset.verdict = row.verdict;
        button.title = "Review " + num + " " + played.san;
        button.append(
          ...[
            num,
            played.san,
            row.verdict,
            before.line[0] || "—",
            after.label,
          ].map((v) => element("span", v)),
        );
        button.onclick = () => {
          report.close();
          study(i - 1, before, played, row);
        };
        table.append(button);
        const bar = element("button", "");
        const delta = 50 * Math.tanh(after.value / 350);
        bar.style.setProperty("--gap", Math.abs(delta) + "%");

        bar.className = delta >= 0 ? "white" : "black";
        bar.title = num + " " + played.san + " · " + after.label;
        bar.setAttribute("aria-label", bar.title);
        bar.onclick = button.onclick;
        graph.append(bar);
        progress.value = entries.length;
        status.textContent =
          "Stockfish Lite · " +
          entries.length +
          " of " +
          progress.max +
          " moves";
        refresh();
      }
      if (i < moves.length) board.move(moves[i]);
    }
    status.textContent =
      "Stockfish 19 Lite · " +
      entries.length +
      " moves reviewed" +
      (startPly ? " · opening skipped" : "");
  } catch (error) {
    if (active === engine)
      status.textContent =
        "Analysis interrupted. Reopen to retry. " + error.message;
  } finally {
    if (active === engine) stop();
  }
}
