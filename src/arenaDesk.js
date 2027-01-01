import { comparison, monitor } from "./study70.js";
import { sharedHints } from "./coordination7910.js";
import { positionPhase } from "./phase.js";
import { combine } from "./parallel.js";
import { variation } from "./analysis.js";
import { asset } from "./assets.js";
import { scope } from "./record.js";
import {
  ranges,
  validSetup,
  validPresets,
  paired,
  openingOrder,
  ratingSeries,
  breakdown,
  initialStats,
  validateRun,
  accumulate,
} from "./advanced.js";

const el = (id) => document.getElementById(id);
const number = (n) => Math.round(n).toLocaleString();
const pct = (x) => (100 * x).toFixed(1) + "%";
const version = (c) =>
  ({ search85: "8.5", hybrid80: "8.0", search7910: "7.9.10", local: "Local" })[
    c.Version
  ];
const units = (n, c) =>
  c && !paired(c)
    ? n === 1
      ? " game"
      : " games"
    : n === 1
      ? " pair"
      : " pairs";
const modelID = (net) => {
  // A change detector for local weights. Do not duplicate a personal model in every series.
  let a = 0,
    b = 0;
  const json = JSON.stringify(net);
  for (let i = 0; i < json.length; i++) {
    const v = json.charCodeAt(i);
    a = (Math.imul(a, 31) + v) | 0;
    b = (Math.imul(b, 131) + v) | 0;
  }
  return [json.length, a, b].join("/");
};
const fields = [...Object.keys(ranges), "Opening", "Version", "Color", "Speed"];
const config = () =>
  Object.fromEntries(
    fields.map((k) => [
      k,
      k in ranges || k === "Speed"
        ? Number(el("adv" + k).value)
        : el("adv" + k).value,
    ]),
  );
const checkpoint = () => scope("vg-advanced");
const ratings = () => scope("vg-arena-ratings");
function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
export function clearAdvanced() {
  try {
    localStorage.removeItem(checkpoint());
  } catch {}
}
export function resumeAdvanced(size, currentNet) {
  const saved = read(checkpoint());
  if (!validateRun(saved, size)) return;
  const net = currentNet.version(saved.config.Version);
  if (!net || modelID(net) !== saved.model) return;
  return saved;
}
export function advancedControls(currentNet) {
  const threads = Math.min(8, navigator.hardwareConcurrency || 2);
  for (let i = 1; i <= threads; i++)
    el("advWorkers").add(new Option(String(i), String(i)));
  const learn = el("arenaLearn");
  function refresh() {
    const c = config(),
      pairs = paired(c);
    const w = pairs
      ? Math.floor(c.Count / 2) + Number(c.Color === "w") * (c.Count % 2)
      : c.Color === "white"
        ? c.Count
        : 0;
    el("advSplit").textContent = validSetup(c)
      ? w +
        " White · " +
        (c.Count - w) +
        " Black · " +
        (pairs ? "same opening with colours reversed" : "single-colour sample")
      : "Check the search limits and game count.";
    el("advRules").textContent = learn.checked
      ? "Coaching on · lessons can change play. No Elo or automatic resume."
      : "Frozen benchmark · " +
        (pairs
          ? "only complete pairs count toward Elo."
          : "colour bias applies to this estimate.") +
        " Games capped at 200 plies are excluded.";
  }
  function sync(net) {
    const picker = el("advVersion");
    const local = currentNet.version("local");
    const opt = picker.querySelector("[value=local]");
    if (local && !opt)
      picker.add(new Option(local.label || "My local training", "local"));
    if (!local) opt?.remove();
    if (net)
      picker.value =
        net === local ? "local" : net.search85 ? "search85" : "hybrid80";
    refresh();
  }
  el("advancedFields").oninput = learn.onchange = refresh;
  const api = {
    sync,
    refresh,
    load(c) {
      sync();
      for (const k of fields) el("adv" + k).value = String(c[k]);
      learn.checked = false;
      refresh();
    },
  };
  const key = () => scope("vg-arena-presets");
  const picker = el("presetList"),
    input = el("presetName"),
    note = el("presetNote");
  function rows() {
    const items = read(key());
    return validPresets(items) ? items : [];
  }
  function populate(selected) {
    const list = rows();
    picker.replaceChildren(...list.map((r) => new Option(r.name, r.name)));
    if (selected) picker.value = selected;
    picker.disabled =
      el("loadPreset").disabled =
      el("deletePreset").disabled =
        !list.length;
  }
  function store(list, selected) {
    try {
      localStorage.setItem(key(), JSON.stringify(list));
      populate(selected);
      note.textContent = selected ? "Preset saved." : "Preset removed.";
    } catch {
      note.textContent = "Could not save presets. Check storage space.";
    }
  }
  el("savePreset").onclick = () => {
    const name = input.value.trim(),
      c = config();
    if (!name || !validSetup(c)) {
      note.textContent = "Enter a name and valid search limits.";
      return;
    }
    const list = rows(),
      rest = list.filter((r) => r.name !== name);
    if (rest.length >= 16) {
      note.textContent = "Remove a preset first (16 saved).";
      return;
    }
    if (rest.length < list.length && !confirm("Replace this preset?")) return;
    store([...rest, { name, config: c }], name);
  };
  el("deletePreset").onclick = () => {
    if (confirm("Delete this preset?"))
      store(rows().filter((r) => r.name !== picker.value));
  };
  el("loadPreset").onclick = () => {
    const saved = rows().find((r) => r.name === picker.value);
    if (saved?.config.Version === "search7910") {
      if (!confirm("Jonathan 7.9.10 has retired. Load these limits with 8.0?"))
        return;
      saved.config.Version = "hybrid80";
    }
    if (!saved || !currentNet.version(saved.config.Version)) {
      note.textContent = "Preset or model unavailable.";
      return;
    }
    input.value = saved.name;
    api.load({
      ...saved.config,
      Workers: Math.min(threads, saved.config.Workers),
    });
    note.textContent = "Preset loaded with learning off.";
  };
  populate();
  return {
    ...api,
    sync(net) {
      sync(net);
      populate();
      input.value = "";
    },
  };
}

function budgetLabel(c) {
  return (
    version(c) +
    " · " +
    c.Sims +
    " simulations × " +
    c.Workers +
    " · " +
    c.Time +
    " ms vs " +
    c.Elo +
    " · " +
    c.SFTime +
    " ms" +
    (c.Depth ? " · depth " + c.Depth : "") +
    (c.Nodes ? " · " + number(c.Nodes) + " nodes" : "")
  );
}
function interval(r) {
  return (r.low ?? "−∞") + " to " + (r.high ?? "+∞");
}
function report(r) {
  if (!r.pairs) return "No rated games";
  return r.elo == null
    ? r.score === 1
      ? "All wins"
      : "All losses"
    : r.elo + " Elo";
}
function chart(curve) {
  const target = el("advCurve");
  target.replaceChildren();
  if (!curve.length) return;
  const canvas = document.createElement("canvas");
  canvas.width = 780;
  canvas.height = 154;
  canvas.setAttribute(
    "aria-label",
    "Elo trend and uncertainty by completed sample",
  );
  const ctx = canvas.getContext("2d");
  const mid = curve.at(-1).elo ?? 2000;
  const base = Math.min(mid - 400, ...curve.map((r) => r.elo ?? mid));
  const top = Math.max(mid + 400, ...curve.map((r) => r.elo ?? mid));
  const y = (x) =>
    142 - 130 * Math.max(0, Math.min(1, (x - base) / (top - base)));
  const x = (i) => 90 + (675 * i) / Math.max(1, curve.length - 1);
  ctx.font = "19px sans-serif";
  ctx.fillStyle = "#dfc7a6";
  ctx.strokeStyle = "#654536";
  for (const n of [base, (base + top) / 2, top]) {
    ctx.fillText(String(Math.round(n)), 6, y(n) + 6);
    ctx.beginPath();
    ctx.moveTo(80, y(n));
    ctx.lineTo(779, y(n));
    ctx.stroke();
  }
  ctx.beginPath();
  curve.forEach((r, i) => ctx.lineTo(x(i), y(r.high ?? top)));
  for (let i = curve.length - 1; i >= 0; i--)
    ctx.lineTo(x(i), y(curve[i].low ?? base));
  const accent = getComputedStyle(target).getPropertyValue("--gold").trim();
  ctx.fillStyle = accent + "3a";
  ctx.fill();
  ctx.beginPath();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4;
  let started = false;
  curve.forEach((r, i) => {
    if (r.elo == null) {
      started = false;
      return;
    }
    if (!started) ctx.moveTo(x(i), y(r.elo));
    else ctx.lineTo(x(i), y(r.elo));
    ctx.fillStyle = accent;
    ctx.fillRect(x(i) - 3, y(r.elo) - 3, 6, 6);
    started = true;
  });
  ctx.stroke();
  target.append(canvas);
}
function row(target, label, text) {
  const line = document.createElement("div");
  const title = document.createElement("strong");
  title.textContent = label;
  line.append(title, document.createTextNode(text));
  target.append(line);
}
export function historyView() {
  const root = el("advHistory");
  root.replaceChildren();
  const items = read(ratings());
  if (!Array.isArray(items) || !items.length) {
    root.textContent = "No completed benchmarks.";
    return;
  }
  const rated = items
    .slice(0, 30)
    .filter(
      (r) => r?.pairs > 0 && validSetup(r.config) && Number.isFinite(r.score),
    );
  if (rated.length >= 2) {
    const box = document.createElement("section"),
      output = document.createElement("p");
    box.id = "compareRuns";
    const picks = ["Benchmark A", "Benchmark B"].map((name, i) => {
      const select = document.createElement("select");
      select.setAttribute("aria-label", name);
      rated.forEach((r, j) =>
        select.add(
          new Option(
            j +
              1 +
              " · " +
              new Date(r.time).toLocaleDateString() +
              " · " +
              budgetLabel(r.config),
            String(j),
          ),
        ),
      );
      select.selectedIndex = i;
      select.onchange = draw;
      box.append(select);
      return select;
    });
    function draw() {
      const [a, b] = picks.map((s) => rated[Number(s.value)]);
      const { same, delta } = comparison(a, b);
      output.textContent =
        "A vs B · " +
        pct(a.score) +
        " vs " +
        pct(b.score) +
        " · " +
        report(a) +
        " vs " +
        report(b) +
        (same
          ? delta === null
            ? " · No finite difference"
            : " · " + (delta > 0 ? "+" : "") + delta + " Elo"
          : " · Different settings. Compare with care.") +
        " Opening samples may differ.";
    }
    box.append(output);
    root.append(box);
    draw();
  }
  for (const r of items.slice(0, 30)) {
    if (!Number.isInteger(r?.pairs)) continue;
    row(
      root,
      new Date(r.time).toLocaleString() + " · " + report(r),
      (validSetup(r.config)
        ? budgetLabel(r.config) +
          " · " +
          r.config.Count +
          " games · " +
          r.config.Opening +
          " · " +
          r.config.Color
        : r.version + " vs " + r.opponent) +
        " · " +
        (r.pairs
          ? pct(r.score) +
            " · " +
            r.pairs +
            units(r.pairs, r.config) +
            " · 95% " +
            interval(r)
          : "Unrated"),
    );
  }
}

function showMetrics(stats) {
  const root = el("advMetrics");
  root.replaceChildren();
  stats.forEach((r, i) => {
    if (r.moves)
      row(
        root,
        i ? "Stockfish" : "Jonathan",
        "Avg depth " +
          (r.depth / r.moves).toFixed(1) +
          " · " +
          number((r.nodes * 1000) / Math.max(1, r.ms)) +
          (i ? " nodes/s" : " tactical nodes/s") +
          " · " +
          number(r.ms / r.moves) +
          " ms" +
          (i ? "" : " · " + number(r.visits / r.moves) + " simulations"),
      );
  });
}
function showLine(name, board, score, pv, depth, nodes) {
  const white = (board.turn() === "w" ? 1 : -1) * score;
  const label =
    Math.abs(white) > 29000
      ? white > 0
        ? "White mates"
        : "Black mates"
      : (white > 0 ? "+" : "") + (white / 100).toFixed(2);
  const bar = el("advBar"),
    width = Math.round(100 / (1 + Math.exp(-white / 240)));
  bar.firstElementChild.style.width = width + "%";
  bar.setAttribute("aria-valuenow", String(width));
  bar.setAttribute("aria-valuetext", label);
  el("advLine").textContent =
    name +
    " · White " +
    label +
    " · depth " +
    depth +
    " · " +
    number(nodes) +
    " nodes\n" +
    variation(board, pv).join(" ");
}

export function startAdvanced({
  resume,
  size,
  currentNet,
  EngineWorker,
  learn,
}) {
  for (const input of el("advancedFields").querySelectorAll("input")) {
    if (!input.reportValidity())
      throw Error("Check " + input.parentElement.firstChild.textContent);
  }
  const c = resume?.config ?? config(),
    net = currentNet.version(c.Version);
  if (!validSetup(c) || !net || c.Workers > el("advWorkers").length)
    throw Error("Check engine selection and worker limits.");
  const games = resume?.games ?? [],
    stats = resume?.stats ?? [initialStats(), initialStats()];
  const order = resume?.order ?? openingOrder(c, size);
  const model = modelID(net);
  const workers = [],
    pending = new Set();

  let serial = 0,
    last = null;
  let phaseReadings = {};
  let fresh = true;
  el("arenaMonitor").textContent = "";
  el("advLine").textContent = "Waiting for a completed search depth…";
  el("advBar").firstElementChild.style.width = "50%";
  el("advBar").setAttribute("aria-valuenow", "50");
  el("advBar").removeAttribute("aria-valuetext");
  function render() {
    const { latest, curve, skipped, pending } = ratingSeries(c, games);
    const completed = games.filter((g) => g.point != null);
    const score = completed.reduce((n, g) => n + g.point, 0);
    const perGame = games.length
      ? games.reduce((n, g) => n + g.duration, 0) / games.length
      : 0;
    const minutes = Math.ceil(((c.Count - games.length) * perGame) / 60000);
    const final = games.length === c.Count;
    el("advSummary").textContent =
      games.length +
      " / " +
      c.Count +
      " games · " +
      (completed.length
        ? pct(score / completed.length) + " score"
        : "No scored games") +
      " · " +
      (games.length - completed.length) +
      " capped · " +
      (final
        ? "Finished"
        : perGame
          ? "~" + minutes + " min left"
          : "Estimating time…");
    el("estimate").textContent = learn
      ? "Coaching · rating disabled"
      : latest
        ? report(latest) +
          " vs " +
          c.Elo +
          " · " +
          latest.pairs +
          units(latest.pairs, c) +
          " · " +
          pct(latest.score) +
          " rated score"
        : "Awaiting a completed " + (paired(c) ? "pair" : "game");
    chart(learn ? [] : curve);
    el("advInterval").textContent = learn
      ? ""
      : (latest
          ? (final ? "95% interval " : "Interim range ") +
            interval(latest) +
            " · "
          : "") +
        skipped +
        " excluded · " +
        pending +
        " unpaired · " +
        (paired(c) ? "paired" : "single colour") +
        " · relative to this Stockfish setting. Repeated openings and search limits affect the estimate.";
    if (details.open) renderBreakdown();
    showMetrics(stats);
    return latest;
  }
  const details = el("advBreakdown").parentElement;
  details.ontoggle = () => {
    if (details.open) renderBreakdown();
  };
  function renderBreakdown() {
    const list = el("advBreakdown");
    list.replaceChildren();
    const title = document.createElement("b");
    title.textContent = "Mean Stockfish evaluation for Jonathan · pawns";
    list.append(title);
    for (const phase of ["Opening", "Middle", "Ending"]) {
      let sum = 0,
        n = 0;
      for (const game of games) {
        const group = game.readings?.[phase];
        if (group) {
          sum += group.sum;
          n += group.n;
        }
      }
      row(
        list,
        phase === "Middle"
          ? "Middlegame"
          : phase === "Ending"
            ? "Endgame"
            : phase,
        n
          ? (sum / n / 100).toFixed(2) + " · " + n + " searches"
          : "No samples yet",
      );
    }
    for (const [field, name] of [
      ["side", "Jonathan’s colour"],
      ["phase", "Phase at game end"],
      ["opening", "Opening"],
    ]) {
      const label = document.createElement("b");
      label.textContent = name;
      list.append(label);
      for (const group of breakdown(games, field)) {
        const title =
          field === "side"
            ? group.key === "w"
              ? "White"
              : "Black"
            : group.key;
        row(
          list,
          title,
          group.points +
            " / " +
            group.n +
            (group.n ? " · " + pct(group.points / group.n) : "") +
            (group.capped ? " · " + group.capped + " capped" : ""),
        );
      }
    }
  }
  render();
  function save(archive, partial) {
    if (learn) return;
    try {
      if (games.length === c.Count) {
        clearAdvanced();
        const old = read(ratings());
        const item = {
          pairs: 0,
          ...last,
          stats,
          config: c,
          time: Date.now(),
          version: version(c),
          opponent: c.Elo,
        };
        localStorage.setItem(
          ratings(),
          JSON.stringify(
            [item, ...(Array.isArray(old) ? old : [])].slice(0, 30),
          ),
        );
        historyView();
      } else
        localStorage.setItem(
          checkpoint(),
          JSON.stringify({
            model,
            config: c,
            order,
            games,
            stats,
            archive,
            partial,
            phaseReadings,
          }),
        );
    } catch {
      el("advRules").textContent =
        "Storage full. Recent results may only be available in this session. Export PGN before leaving.";
    }
  }
  function ask(w, branch, b, moves, net, profile, id, hints) {
    return new Promise((resolve, reject) => {
      const finish = (error, result) => {
        clearTimeout(timer);
        pending.delete(finish);
        w.onmessage = w.onerror = null;
        error ? reject(error) : resolve(result);
      };
      pending.add(finish);
      const timer = setTimeout(
        () => finish(Error("Jonathan search timed out")),
        c.Time + 15000,
      );
      w.onerror = () => finish(Error("Jonathan worker unavailable"));
      w.onmessage = ({ data }) => {
        if (data.id !== id) return;
        if (data.info) {
          const { score, pv, depth, nodes } = data.info;
          showLine("Jonathan", b, score, pv, depth, nodes);
        } else if (data.error || !data.move || data.offline)
          finish(
            Error(
              data.error ||
                (data.offline ? "Jonathan policy unavailable" : "Missing move"),
            ),
          );
        else finish(null, data);
      };
      w.postMessage({
        id,
        branch,
        hints,
        level: "tree",
        moves,
        net,
        profile,
        examples: [],
        personality: "balanced",
        url: asset("./policy.bin"),
        gpu: false,
        live: true,
        simulations: c.Sims,
        budget: c.Time,
      });
    });
  }
  return {
    c,
    net,
    order,
    games,
    resumeReadings(rows) {
      for (const k of ["Opening", "Middle", "Ending"]) {
        const sample = rows?.[k];
        if (
          Number.isFinite(sample?.sum) &&
          Number.isInteger(sample.n) &&
          sample.n > 0
        )
          phaseReadings[k] = sample;
      }
    },
    save,
    async move(board, mine, engine, selected, profile) {
      const start = performance.now();
      let result;
      if (mine) {
        if (fresh && !profile) profile = null;
        fresh = false;
        const id = ++serial,
          moves = board.history({ verbose: true }).map((m) => m.lan);
        const tasks = [],
          hints = selected.search85 ? sharedHints(c.Workers) : undefined;
        for (let i = 0; i < c.Workers; i++) {
          workers[i] ??= new EngineWorker();
          tasks.push(
            ask(workers[i], i, board, moves, selected, profile, id, hints),
          );
        }
        result = combine(await Promise.all(tasks));
        el("arenaMonitor").textContent = monitor(
          result,
          performance.now() - start,
        );
        if (result.mate)
          showLine(
            "Jonathan",
            board,
            30000,
            [result.move],
            result.depth ?? 1,
            result.tacticalNodes,
          );
      } else {
        result = await engine.search(board, {
          elo: c.Elo,
          nodes: c.Nodes,
          ms: c.SFTime,
          depth: c.Depth,
          progress(depth, nodes, { score, variation }) {
            showLine(
              "Stockfish",
              board,
              score.type === "mate"
                ? Math.sign(score.value) * 30000
                : score.value,
              variation,
              depth,
              nodes,
            );
          },
        });
      }
      if (!mine && result.score?.type === "cp") {
        // Stockfish always searches the side opposite Jonathan.
        const phase = positionPhase(board.fen());
        const sample = (phaseReadings[phase] ??= { sum: 0, n: 0 });
        sample.n++;
        sample.sum -= result.score.value;
      }
      accumulate(stats[mine ? 0 : 1], result, performance.now() - start);
      showMetrics(stats);
      return result.move;
    },
    finish(game, archive) {
      games.push({ ...game, readings: phaseReadings });
      phaseReadings = {};
      fresh = true;
      last = render();
      save(archive);
    },
    close() {
      for (const finish of pending) finish(Error("Stopped"));
      for (const w of workers) w.terminate();
    },
  };
}
