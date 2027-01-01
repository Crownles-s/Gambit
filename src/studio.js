import { studyStats, validShelf, monitor } from "./study70.js";
import { Chess } from "chess.js";
import { variation } from "./analysis.js";
import { parseGame } from "./judge.js";
import { player, persist, scope } from "./record.js";
import { historyRows, phaseStats } from "./autopilot.js";
import { trainingStats, openingMoves, lessonsFor } from "./insights.js";

const $ = (id) => document.getElementById(id);
function node(tag, text = "", cls = "") {
  const el = document.createElement(tag);
  el.textContent = text;
  el.className = cls;
  return el;
}
function action(label, run) {
  const button = node("button", label);
  button.onclick = run;
  return button;
}
const percent = (n, total) =>
  total ? ((100 * n) / total).toFixed(1) + "%" : "—";
export function describeSearch(fen, { score, pv, candidates, depth, visits }) {
  const b = new Chess(fen);
  const moves = b.moves({ verbose: true });
  const value =
    Math.abs(score) > 29000
      ? (score > 0 ? "Winning" : "Losing") + " mate"
      : (score / 100).toFixed(2);
  return (
    "Depth " +
    depth +
    " · " +
    visits +
    " simulations · " +
    value +
    " for " +
    (b.turn() === "w" ? "White" : "Black") +
    "\nLine  " +
    variation(b, pv).join(" ") +
    "\nCandidates  " +
    candidates.map((m) => moves.find((a) => a.lan === m)?.san).join(" · ")
  );
}

function chart(values, title) {
  const plot = node("div", "", "studyChart");
  plot.setAttribute("aria-label", title);
  values.forEach((v, i) => {
    const bar = node("span");
    bar.title = title + " " + (i + 1) + " · " + v.toFixed(1) + "%";
    bar.style.height = Math.max(2, Math.min(100, v)) + "%";
    plot.append(bar);
  });
  return plot;
}

export function setupStudio({
  storage,
  currentNet,
  sprite,
  reviewSaved,
  playPosition,
  EngineWorker,
  asset,
  prefs,
}) {
  const dialog = $("studio"),
    tabs = [...$("studioTabs").children];
  let sandbox;
  function editor() {
    return (sandbox ??= boardEditor({
      currentNet,
      playPosition,
      sprite,
      EngineWorker,
      asset,
      prefs,
    }));
  }
  let line = [],
    games = [];
  function openPosition(fen, msg) {
    try {
      editor().load(fen, msg);
      show("sandbox");
    } catch {
      $("gameNotice").textContent = "This position could not be loaded.";
    }
  }
  function dashboard() {
    const owner = player(),
      duels = owner.archive.filter((g) => g.versusBot);
    const history = historyRows(storage.read("tree-history")),
      stats = trainingStats(history);
    const panel = $("overview");
    panel.replaceChildren();
    function card(label, value, detail) {
      const box = node("article");
      box.append(
        node("small", label),
        node("strong", value),
        node("p", detail),
      );
      panel.append(box);
      return box;
    }
    const reviewed = duels
      .filter((g) => Number.isFinite(g.review?.accuracy))
      .reverse();
    const last = reviewed.at(-1)?.review;
    const form = card(
      "Your duels",
      owner.wins + " / " + owner.played + " won",
      reviewed.length
        ? "Latest accuracy " +
            last.accuracy.toFixed(1) +
            "% · " +
            reviewed.length +
            " reviews"
        : "Review a duel to chart accuracy.",
    );
    if (reviewed.length)
      form.append(
        chart(
          reviewed.map((g) => g.review.accuracy),
          "Accuracy",
        ),
      );
    const estimates = reviewed.filter((g) => g.review.opponentBand).slice(-5);
    const bands = card(
      "Review estimates",
      last?.band ? "You · " + last.band : "Awaiting review",
      "Jonathan · estimated Elo bands from recent duels, across difficulty settings",
    );
    for (const g of estimates)
      bands.append(
        node(
          "div",
          new Date(g.time).toLocaleDateString() + " · " + g.review.opponentBand,
        ),
      );
    if (!estimates.length)
      bands.append(node("div", "Needs 8 non-book decisions per side."));
    const ratings = storage.read(scope("arena-ratings"));
    if (Array.isArray(ratings) && ratings.length) {
      const box = card(
        "Arena · Jonathan vs Stockfish",
        "Estimated strength",
        "Completed benchmarks · latest first",
      );
      for (const row of ratings.slice(0, 6)) {
        if (!Number.isInteger(row?.pairs) || !row.pairs) continue;
        const value =
          row.elo == null ? percent(row.score, 1) + " score" : row.elo + " Elo";
        box.append(
          node(
            "div",
            new Date(row.time).toLocaleDateString() +
              " · " +
              row.version +
              " · " +
              value +
              " · " +
              row.pairs +
              " pairs vs " +
              row.opponent,
          ),
        );
      }
    }
    const training = card(
      "Shared training",
      history.filter((r) => r.saved).length +
        " / " +
        history.length +
        " accepted",
      stats.speed == null
        ? "No timed updates yet"
        : stats.speed.toFixed(1) +
            " positions/s during fitting and validation · " +
            (stats.efficiency ?? 0).toFixed(4) +
            " policy loss saved per 100 checked games",
    );
    if (stats.strength.length) {
      training.append(
        chart(stats.strength, "First choice agreement"),
        node(
          "small",
          "Reference agreement · " +
            stats.strength.at(-1).toFixed(1) +
            "% latest",
        ),
      );
    }
    const sample = card(
      "Stockfish checks",
      stats.scored
        ? (stats.cp / stats.scored).toFixed(1) + " average cp loss"
        : "No cp samples",
      stats.n
        ? stats.scored +
            " scored · " +
            percent(stats.blunders, stats.n) +
            " blunders in " +
            stats.n +
            " checks · " +
            percent(stats.missed, stats.tactics) +
            " missed in " +
            stats.tactics +
            " forcing positions"
        : "Enable Autopilot in Train for held-out move checks.",
    );
    if (stats.n)
      sample.append(
        node(
          "small",
          "Blunder ≥200 cp · missed check, capture or promotion ≥100 cp · lost or allowed mate counts in both where applicable.",
        ),
      );
    const phases = card(
      "Autopilot by phase",
      "Move agreement",
      "Teaching samples",
    );
    for (const { phase, n, misses } of phaseStats(history).rows)
      phases.append(
        node("div", phase + " · " + percent(n - misses, n) + " (" + n + ")"),
      );
    const lessons = lessonsFor(duels).slice(0, 3);
    const coach = card(
      "Personal coach",
      "Try again",
      lessons.length
        ? "Revisit your most frequent themes."
        : "Review a duel to collect practice positions.",
    );
    for (const item of lessons)
      coach.append(
        action(item.theme + " × " + item.n, () =>
          openPosition(
            item.fen,
            item.theme +
              " · " +
              (item.advice || "Try a move before analysing."),
          ),
        ),
      );
    const stats70 = studyStats(duels);
    const heat = card(
      "Mistake map",
      "Move destinations",
      "Selected turning points in newly reviewed duels. Choose a square to revisit the position.",
    );
    if (stats70.squares.size) {
      const grid = node("div", "", "mistakeGrid");
      const peak = Math.max(
        ...Array.from(stats70.squares.values(), (v) => v.length),
      );
      for (const rank of "87654321")
        for (const file of "abcdefgh") {
          const sq = file + rank,
            list = stats70.squares.get(sq) ?? [];
          const cell = action(list.length ? String(list.length) : "", () =>
            openPosition(list[0].fen, sq + " · " + list[0].theme),
          );
          cell.disabled = !list.length;
          cell.title = sq + " · " + list.length + " turning points";
          cell.setAttribute("aria-label", cell.title);
          cell.style.setProperty(
            "--heat",
            String(0.18 + (0.78 * list.length) / peak),
          );
          grid.append(cell);
        }
      heat.append(grid);
    }
    const openingCard = card(
      "Opening results",
      "Personal duels",
      "Win rate and turning points in reviewed games",
    );
    for (const r of stats70.openings.slice(0, 10))
      openingCard.append(
        node(
          "p",
          r.name +
            " · " +
            r.count +
            " games · " +
            percent(r.wins, r.count) +
            " won · " +
            r.draws +
            " draws · " +
            r.mistakes +
            " turning points in " +
            r.reviewed +
            " reviews",
        ),
      );
    if (history.length) {
      const details = node("details");
      details.append(node("summary", "Training decisions · " + history.length));
      for (const row of history) details.append(node("p", row.reason));
      panel.append(details);
    }
  }
  function library() {
    const query = $("findGame").value.trim().toLowerCase(),
      filter = $("gameFilter").value;
    const list = $("gameList");
    list.replaceChildren();
    const items = player().archive.filter(
      (g) =>
        (filter === "All games" ||
          (filter === "Bookmarked"
            ? g.star
            : g.result !== "*" && g.outcome === filter)) &&
        [g.opening, g.mode, g.pgn, g.collection]
          .join(" ")
          .toLowerCase()
          .includes(query),
    );
    $("gameNotice").textContent = items.length + " games · newest first";
    for (const g of items) {
      const row = node("article", "", "studioRow"),
        title = node("div");
      title.append(
        node("b", g.opening || g.mode),
        node(
          "small",
          new Date(g.time).toLocaleDateString() +
            " · " +
            (g.imported ? g.result : g.outcome) +
            " · " +
            g.plies +
            " plies",
        ),
      );
      const collection = node("input");
      collection.placeholder = "Collection";
      collection.setAttribute("aria-label", "Collection");
      collection.maxLength = 32;
      collection.value = g.collection || "";
      collection.onchange = () => {
        const old = g.collection;
        g.collection = collection.value.trim();
        if (!persist()) {
          g.collection = old;
          collection.value = old || "";
          $("gameNotice").textContent = "Cannot save collection.";
        }
      };
      const star = action(g.star ? "★" : "☆", () => {
        g.star = !g.star;
        if (!persist()) {
          g.star = !g.star;
          $("gameNotice").textContent = "Cannot save bookmark.";
          return;
        }
        library();
      });
      star.setAttribute("aria-label", g.star ? "Remove bookmark" : "Bookmark");
      row.append(
        star,
        title,
        collection,
        action("Review", () => {
          try {
            reviewSaved(g.pgn);
            dialog.close();
          } catch {
            $("gameNotice").textContent = "Unable to open this game.";
          }
        }),
        action("PGN", () => {
          const a = node("a");
          a.href = URL.createObjectURL(
            new Blob([g.pgn], { type: "application/x-chess-pgn" }),
          );
          a.download = "Gambit-" + g.time + ".pgn";
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        }),
      );
      row.append(
        action("Remove", () => {
          if (
            !confirm(
              "Remove this game from your library? Lifetime duel totals will stay the same.",
            )
          )
            return;
          const archive = player().archive,
            index = archive.indexOf(g);
          if (index < 0) return;
          archive.splice(index, 1);
          if (!persist()) {
            archive.splice(index, 0, g);
            $("gameNotice").textContent = "Cannot save changes.";
            return;
          }
          games = [];
          line = [];
          library();
        }),
      );
      list.append(row);
    }
  }
  $("findGame").oninput = $("gameFilter").onchange = library;
  $("loadStudy").onclick = () => $("studyFile").click();
  $("studyFile").onchange = async (e) => {
    const file = e.target.files[0],
      owner = player();
    e.target.value = "";
    if (!file) return;
    try {
      if (file.size > 150000) throw Error("Choose one game under 150 KB.");
      const board = parseGame(await file.text()),
        tags = board.getHeaders();
      if (owner !== player()) return;
      if (owner.archive.length >= 100)
        throw Error("Archive full. Remove a game to make room.");
      const result = tags.Result || "*";
      const item = {
        mode: "Imported",
        imported: true,
        opening: tags.Opening || tags.Event || "Imported game",
        outcome: result === "1-0" ? "Win" : result === "0-1" ? "Loss" : "Draw",
        result,
        side: "w",
        versusBot: false,
        time: Date.now(),
        plies: board.history().length,
        pgn: board.pgn(),
      };
      owner.archive.unshift(item);
      if (!persist()) {
        owner.archive.shift();
        throw Error("Storage full. Game not saved.");
      }
      $("findGame").value = "";
      $("gameFilter").selectedIndex = 0;
      library();
    } catch (error) {
      $("gameNotice").textContent = error.message;
    }
  };
  function openings() {
    const panel = $("explorer"),
      rows = openingMoves(games, line),
      n = rows.reduce((a, r) => a + r.n, 0);
    panel.replaceChildren(
      node("h3", line.join(" ") || "Starting position"),
      node("p", n + " personal duels with a recorded next move"),
    );
    const tools = node("div", "", "studioRow");
    tools.append(
      action("Back", () => {
        line.pop();
        openings();
      }),
      action("Reset", () => {
        line = [];
        openings();
      }),
      action("Analyse position", () => {
        const b = new Chess();
        for (const m of line) b.move(m);
        openPosition(b.fen(), line.join(" "));
      }),
    );
    panel.append(tools);
    for (const r of rows)
      panel.append(
        action(
          r.move +
            "   ·   " +
            r.n +
            " games   ·   " +
            percent(r.n, n) +
            " played   ·   " +
            percent(r.wins, r.n) +
            " won   ·   " +
            r.draws +
            " drawn",
          () => {
            line.push(r.move);
            openings();
          },
        ),
      );
    if (!rows.length)
      panel.append(
        node("p", "No further moves here. Play a duel or try another line."),
      );
  }
  function show(name) {
    for (const btn of tabs) {
      const active = btn.dataset.pane === name;
      btn.setAttribute("aria-pressed", String(active));
      $(btn.dataset.pane).hidden = !active;
    }
    if (name === "sandbox") {
      editor();
      $("positionShelf").open = false;
    } else sandbox?.stop();
    if (name === "overview") dashboard();
    if (name === "library") library();
    if (name === "explorer") {
      if (!games.length)
        games = player()
          .archive.filter((g) => g.versusBot && !g.pgn.includes("[FEN "))
          .flatMap((g) => {
            try {
              return [{ ...g, moves: parseGame(g.pgn).history().slice(0, 30) }];
            } catch {
              return [];
            }
          });
      openings();
    }
  }
  tabs.forEach((btn) => (btn.onclick = () => show(btn.dataset.pane)));
  dialog.addEventListener("close", () => sandbox?.stop());
  $("openStudio").onclick = () => {
    line = [];
    games = [];
    $("studioPlayer").textContent = player().name + " · Gambit";
    show("overview");
    dialog.showModal();
  };
}

function boardEditor({
  currentNet,
  playPosition,
  sprite,
  EngineWorker,
  asset,
  prefs,
}) {
  const tool = $("studioTool"),
    note = $("studioNote"),
    field = $("studioFen"),
    turn = $("studioTurn"),
    board = $("studioBoard");
  const squares = Array.from(
    { length: 64 },
    (_, i) => "abcdefgh"[i % 8] + (8 - (i >> 3)),
  );
  const names = {
    k: "king",
    q: "queen",
    r: "rook",
    b: "bishop",
    n: "knight",
    p: "pawn",
  };
  for (const color of ["w", "b"])
    for (const [type, name] of Object.entries(names))
      tool.add(
        new Option((color === "w" ? "White " : "Black ") + name, color + type),
      );
  const previous = [];
  let game = new Chess(),
    from,
    flip = false,
    worker,
    timer,
    suggestion;
  function stop() {
    clearTimeout(timer);
    worker?.terminate();
    worker = null;
    $("studioThink").disabled = false;
  }
  function shelf() {
    const list = $("positionList"),
      owner = player();
    const items = validShelf(owner.positions) ? owner.positions : [];
    list.replaceChildren();
    for (const item of items) {
      const line = node("div", "", "studioRow");
      line.append(
        action(item.note || item.fen.split(" ")[0], () => {
          load(item.fen, item.note);
          $("positionNote").value = item.note;
        }),
        action("Remove", () => {
          if (!confirm("Remove this saved position?")) return;
          owner.positions = items.filter((r) => r !== item);
          if (!persist()) {
            owner.positions = items;
            note.textContent = "Storage full.";
          }
          shelf();
        }),
      );
      list.append(line);
    }
    if (!items.length) list.textContent = "No positions saved yet.";
  }
  $("positionShelf").ontoggle = shelf;
  $("savePosition").onclick = () => {
    try {
      const fen = playable().fen(),
        owner = player(),
        old = owner.positions ?? [];
      if (!validShelf(old)) throw Error("Check your saved positions.");
      const rest = old.filter((r) => r.fen !== fen);
      if (rest.length >= 40) throw Error("Remove a position first (40 saved).");
      owner.positions = [
        { fen, note: $("positionNote").value.trim() },
        ...rest,
      ];
      if (!persist()) {
        owner.positions = old;
        throw Error("Storage full.");
      }
      shelf();
      note.textContent = "Position saved.";
    } catch (e) {
      note.textContent = e.message;
    }
  };
  $("copyFen").onclick = async () => {
    try {
      await navigator.clipboard.writeText(game.fen());
      note.textContent = "FEN copied.";
    } catch {
      field.value = game.fen();
      field.select();
      note.textContent = "Press Ctrl+C to copy the selected FEN.";
    }
  };
  $("playFen").onclick = () => {
    try {
      const b = playable();
      if (b.isGameOver())
        throw Error("Choose a position with moves remaining.");
      stop();
      $("studio").close();
      playPosition(b);
    } catch (e) {
      note.textContent = e.message;
    }
  };
  function draw() {
    board.replaceChildren();
    field.value = game.fen();
    turn.value = game.turn();
    $("studioBack").disabled = !previous.length;
    for (const sq of flip ? squares.slice().reverse() : squares) {
      const piece = game.get(sq),
        cell = action("", () => click(sq));
      cell.className = game.squareColor(sq);
      cell.setAttribute(
        "aria-label",
        sq + (piece ? " " + piece.color + " " + names[piece.type] : ""),
      );
      cell.setAttribute("aria-pressed", String(from === sq));
      if (piece) cell.append(sprite(piece));
      board.append(cell);
    }
  }
  function changed(message = "") {
    stop();
    from = suggestion = null;
    $("studioPlay").disabled = true;
    $("studioLines").replaceChildren();
    note.textContent = message;
    draw();
  }
  function remember() {
    previous.push(game.fen());
    if (previous.length > 100) previous.shift();
  }
  function load(fen, message) {
    const next = new Chess(fen);
    previous.length = 0;
    tool.value = "";
    game = next;
    changed(message);
  }
  function play(move) {
    const before = game.fen();
    try {
      const m = game.move(move);
      previous.push(before);
      changed(m.san);
    } catch {
      note.textContent = "That move is not legal.";
    }
  }
  function playable() {
    const b = new Chess(game.fen());
    for (const color of ["w", "b"]) {
      const pieces = b
        .board()
        .flat()
        .filter((p) => p?.color === color);
      if (pieces.length > 16 || pieces.filter((p) => p.type === "p").length > 8)
        throw Error("Too many pieces for one side.");
    }
    const other = b.turn() === "w" ? "b" : "w";
    const king = b.findPiece({ type: "k", color: other })[0];
    if (b.isAttacked(king, b.turn()))
      throw Error("The side that just moved is in check.");
    return b;
  }
  function click(sq) {
    if (tool.value) {
      remember();
      if (tool.value === "-") game.remove(sq);
      else if (!game.put({ type: tool.value[1], color: tool.value[0] }, sq)) {
        previous.pop();
        note.textContent = "Remove the existing king first.";
        return;
      }
      changed();
      return;
    }
    try {
      playable();
    } catch (e) {
      note.textContent = e.message;
      return;
    }
    if (game.get(sq)?.color === game.turn()) {
      from = from === sq ? null : sq;
      draw();
      return;
    }
    if (from) play({ from, to: sq, promotion: $("studioPromote").value });
  }
  $("studioBack").onclick = () => {
    if (previous.length) {
      game = new Chess(previous.pop(), { skipValidation: true });
      changed();
    }
  };
  $("studioStart").onclick = () => load(new Chess().fen());
  $("studioFlip").onclick = () => {
    flip = !flip;
    draw();
  };
  $("studioClear").onclick = () => {
    remember();
    game.clear();
    tool.value = "wk";
    changed(
      "Place both kings and the remaining pieces, then select Play legal moves.",
    );
  };
  turn.onchange = () => {
    remember();
    const parts = game.fen().split(" ");
    parts[1] = turn.value;
    parts[3] = "-";
    game = new Chess(parts.join(" "), { skipValidation: true });
    changed();
  };
  tool.onchange = () => {
    from = null;
    draw();
  };
  $("studioLoad").onclick = () => {
    try {
      load(field.value.trim());
    } catch (e) {
      note.textContent = e.message;
    }
  };
  $("studioPlay").onclick = () => {
    if (suggestion) {
      tool.value = "";
      play(suggestion);
    }
  };
  $("studioVersion").onchange = () => {
    stop();
    suggestion = null;
    $("studioPlay").disabled = true;
    note.textContent = "";
  };
  $("studioThink").onclick = () => {
    stop();
    try {
      const b = playable();
      if (b.isGameOver()) {
        note.textContent = b.isCheckmate() ? "Checkmate" : "Draw";
        return;
      }
      const key = $("studioVersion").value,
        net = currentNet.version(key),
        fen = b.fen();
      const w = (worker = new EngineWorker());
      const duration = prefs.think || 1000,
        started = performance.now();
      $("studioThink").disabled = true;
      $("studioPlay").disabled = true;
      note.textContent = "Searching…";
      timer = setTimeout(() => {
        stop();
        note.textContent = "Search timed out. Try again.";
      }, duration + 10000);
      let line = "";
      w.onmessage = ({ data }) => {
        if (worker !== w) return;
        if (data.info) {
          line = describeSearch(fen, data.info);
          note.textContent = line;
          return;
        }
        stop();
        if (!data.move) {
          note.textContent = "Search unavailable.";
          return;
        }
        suggestion = data.move;
        $("studioPlay").disabled = false;
        const san = b.move(data.move).san;
        const result = node(
          "article",
          $("studioVersion").selectedOptions[0].textContent +
            " · " +
            san +
            "\n" +
            (line || data.visits + " simulations"),
        );
        const list = $("studioLines");
        list.prepend(result);
        if (list.children.length > 4) list.lastChild.remove();
        note.textContent =
          "Suggestion · " +
          san +
          " · " +
          monitor(data, performance.now() - started);
      };
      w.onerror = () => {
        if (worker === w) {
          stop();
          note.textContent = "Worker unavailable.";
        }
      };
      w.postMessage({
        id: 1,
        fen,
        net,
        level: "tree",
        budget: duration,
        simulations: prefs.simulations,
        cache: prefs.cache,
        gpu: prefs.gpu !== false && prefs.power !== "Battery",
        moves: [],
        examples: [],
        live: true,
        url: asset("./policy.bin"),
      });
    } catch (error) {
      stop();
      note.textContent = error.message;
    }
  };
  draw();
  return { stop, load };
}
