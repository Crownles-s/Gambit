import { Chess } from "chess.js";
import { miniBoard } from "./boardKit.js";
import { season, continuationsFor } from "./season.js";
import { lesson } from "./coach.js";
const el = (id) => document.getElementById(id);
function element(tag, text) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  return node;
}
export function compareLines(row, flip) {
  const { left, right, same } = continuationsFor(row);
  const max = Math.max(left.length, right.length) - 1;
  let index = 1;
  el("leftTitle").textContent = same ? "Alternative" : "Played";
  el("lineReason").textContent = lesson(row).text;
  function draw() {
    for (const [id, steps] of [
      ["left", left],
      ["right", right],
    ]) {
      const cursor = Math.min(index, steps.length - 1);
      const frame = steps[cursor];
      miniBoard(
        el(id + "Line"),
        new Chess(frame.fen),
        flip,
        () => {},
        null,
        frame.move,
      );
      const root = el(id + "Steps");
      root.replaceChildren();
      steps.slice(1).forEach(({ move }, i) => {
        const button = element("button", move.san);
        button.setAttribute("aria-pressed", String(i + 1 === cursor));
        button.onclick = () => {
          index = i + 1;
          draw();
          root.children[i].focus({ preventScroll: true });
        };
        root.append(button);
      });
      if (cursor)
        root.scrollTop = Math.max(
          0,
          root.children[cursor - 1].offsetTop - root.offsetTop - 16,
        );
      if (index >= steps.length) root.append(element("small", " End of line"));
    }
    el("twinsStep").textContent = index ? index + " / " + max : "Start";
    el("twinsPrev").disabled = index === 0;
    el("twinsNext").disabled = index === max;
  }
  el("twinsPrev").onclick = () => {
    if (index > 0) index--;
    draw();
    if (!index) el("twinsNext").focus({preventScroll:true});
  };
  el("twinsNext").onclick = () => {
    if (index < max) index++;
    draw();
    if (index===max) el("twinsPrev").focus({preventScroll:true});
  };
  el("twins").onkeydown = (e) => {
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      el(e.key === "ArrowLeft" ? "twinsPrev" : "twinsNext").click();
    }
  };
  el("twins").showModal();
  draw();
}
export function drawSeason(owner, limit, side) {
  const root = el("season");
  root.replaceChildren();
  const { games, points, rows } = season(owner.archive, limit, side);
  if (!games.length) return;
  root.append(element("h4", "Rolling score"));
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 340 100");
  svg.setAttribute("role", "img");
  svg.setAttribute(
    "aria-label",
    "Running score, oldest to newest, up to ten duels per point. " +
      points.join("%, ") +
      "%.",
  );
  function shape(tag, attrs) {
    const n = document.createElementNS(ns, tag);
    for (const [name, value] of Object.entries(attrs))
      n.setAttribute(name, value);
    svg.append(n);
    return n;
  }
  for (const v of [0, 50, 100]) {
    const y = 90 - 0.8 * v;
    shape("line", {
      x1: 38,
      y1: y,
      x2: 333,
      y2: y,
      stroke: "#765944",
      "stroke-dasharray": "3 4",
    });
    shape("text", {
      x: 1,
      y: y + 4,
      fill: "#dcc5a5",
      "font-size": 11,
    }).textContent = v + "%";
  }
  const x = (i) => 40 + (i * 290) / Math.max(1, points.length - 1);
  shape("polyline", {
    points: points.map((v, i) => x(i) + "," + (90 - v * 0.8)).join(" "),
    fill: "none",
    stroke: "#f5c77e",
    "stroke-width": 2.5,
  });
  const cursor = shape("circle", { r: 4, fill: "#fff4ce", stroke: "#602421" });
  const slider = element("input"),
    note = element("output");
  slider.type = "range";
  slider.min = 1;
  slider.max = games.length;
  slider.value = games.length;
  slider.hidden = games.length === 1;
  slider.setAttribute("aria-label", "Inspect duel");
  slider.oninput = () => {
    const i = slider.value - 1,
      g = games[i];
    cursor.setAttribute("cx", x(i));
    cursor.setAttribute("cy", 90 - points[i] * 0.8);
    note.textContent =
      "Duel " +
      (i + 1) +
      " · " +
      g.outcome +
      " · " +
      points[i] +
      "% over " +
      Math.min(i + 1, 10) +
      " · " +
      (g.opening || "Unclassified");
  };
  slider.oninput();
  root.append(svg, slider, note);
  if (!rows.length) return;
  root.append(
    element("h4", "Opening results"),
    element(
      "p",
      "Points as a share of games. Draws count half. Select a family to see its archived duels.",
    ),
  );
  const table = element("table"),
    head = table.insertRow();
  for (const label of ["Family", "White", "Black"])
    head.append(element("th", label));
  for (const r of rows) {
    const tr = table.insertRow(),
      btn = element("button", r.name);
    btn.onclick = () => {
      const input = el("archiveSearch");
      input.value = r.name;
      input.dispatchEvent(new Event("input"));
      input.focus();
    };
    tr.insertCell().append(btn);
    for (const cell of [r.w, r.b]) {
      const td = tr.insertCell();
      td.textContent = cell.n ? cell.score + "%" : "—";
      if (cell.n) {
        td.append(
          element("small", cell.n + " game" + (cell.n === 1 ? "" : "s")),
        );
        td.className =
          cell.n < 3
            ? "sparse"
            : cell.score < 40
              ? "weak"
              : cell.score >= 60
                ? "strong"
                : "even";
      }
    }
  }
  const wrap = element("div");
  wrap.className = "heat";
  wrap.append(table);
  root.append(
    wrap,
    element(
      "small",
      "Shading starts at three games per color. Red below 40% · Green at 60% or above.",
    ),
  );
}
