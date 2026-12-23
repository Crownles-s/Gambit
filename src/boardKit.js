import { asset } from "./assets.js";
const pieces = {
  k: "king",
  q: "queen",
  n: "knight",
  b: "bishop",
  r: "rook",
  p: "pawn",
};
export function miniBoard(root, board, flip, pick, selected, last) {
  const legal = selected
    ? board.moves({ square: selected, verbose: true })
    : [];
  const interactive = ![
    "arenaBoard",
    "lcBoard",
    "leftLine",
    "rightLine",
  ].includes(root.id);
  root.querySelector(".lessonArrow")?.remove();
  const previous = root.querySelector('button[tabindex="0"]')?.dataset.square;
  const active = previous || selected || (flip ? "e7" : "e2");
  if (!root.hasAttribute("role")) root.setAttribute("role", "group");
  if (!root.hasAttribute("aria-label"))
    root.setAttribute(
      "aria-label",
      interactive
        ? "Chessboard. Use arrow keys and Enter to move."
        : "Spectator board",
    );
  if (interactive && !root.onkeydown) {
    root.onkeydown = (e) => {
      const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -8, ArrowDown: 8 }[
        e.key
      ];
      const i = Array.prototype.indexOf.call(root.children, e.target);
      if (!delta || i < 0) return;
      e.preventDefault();
      e.stopPropagation();
      if (
        Math.abs(delta) === 1 &&
        Math.floor(i / 8) !== Math.floor((i + delta) / 8)
      )
        return;
      const next = root.children[i + delta];
      if (!next?.dataset.square) return;
      e.target.tabIndex = -1;
      next.tabIndex = 0;
      next.focus({ preventScroll: true });
    };
    root.onfocusin = (e) => {
      if (!e.target.dataset.square) return;
      const old = root.querySelector('[tabindex="0"]');
      if (old !== e.target) {
        if (old) old.tabIndex = -1;
        e.target.tabIndex = 0;
      }
    };
  }
  // Keep cells and unchanged piece images mounted when only highlights change.
  const targets = new Set(legal.map((m) => m.to));
  for (let i = 0; i < 64; i++) {
    const j = flip ? 63 - i : i;
    const sq = "abcdefgh"[j % 8] + (8 - (j >> 3));
    const btn = root.children[i] || document.createElement("button"),
      piece = board.get(sq);
    btn.className = "cell" + (((j % 8) + (j >> 3)) % 2 ? " dark" : "");
    btn.dataset.square = sq;
    btn.tabIndex = interactive && sq === active ? 0 : -1;
    btn.setAttribute("aria-pressed", String(selected === sq));
    if (!interactive) btn.setAttribute("aria-disabled", "true");
    btn.setAttribute(
      "aria-label",
      sq +
        (piece
          ? " " +
            (piece.color === "w" ? "White " : "Black ") +
            pieces[piece.type]
          : " empty") +
        (targets.has(sq) ? ", legal destination" : ""),
    );
    if (selected === sq) btn.classList.add("chosen");
    if ([last?.to, last?.from].includes(sq)) btn.classList.add("last");
    if (targets.has(sq)) btn.classList.add("target");
    btn.onclick = () => pick(sq);
    const signature = sq + (piece ? piece.color + piece.type : "");
    if (btn.dataset.content === signature) continue;
    btn.dataset.content = signature;
    btn.replaceChildren();
    if (piece) {
      const img = document.createElement("img");
      img.src = asset(
        "./pieces/" +
          (piece.color === "w" ? "light" : "dark") +
          "-" +
          pieces[piece.type] +
          ".png",
      );
      img.draggable = false;
      img.alt = "";
      btn.append(img);
    }
    if (i % 8 === 0 || i >= 56) {
      const label = document.createElement("b");
      label.textContent = (i % 8 === 0 ? sq[1] : "") + (i >= 56 ? sq[0] : "");
      btn.append(label);
    }
    if (!btn.parentNode) root.append(btn);
  }
}
export function arrow(root, lan, flip) {
  root.querySelector(".lessonArrow")?.remove();
  if (!lan) return;
  const point = (sq) => {
    const x = sq.charCodeAt(0) - 97,
      y = 8 - Number(sq[1]);
    return [flip ? 7.5 - x : x + 0.5, flip ? 7.5 - y : y + 0.5];
  };
  const [x, y] = point(lan),
    [u, v] = point(lan.slice(2)),
    len = Math.hypot(u - x, v - y);
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 8 8");
  svg.classList.add("lessonArrow");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(svg.namespaceURI, "path");
  path.setAttribute(
    "transform",
    "translate(" +
      x +
      " " +
      y +
      ") rotate(" +
      (Math.atan2(v - y, u - x) * 180) / Math.PI +
      ")",
  );
  path.setAttribute(
    "d",
    "M.12 -.085 H" +
      (len - 0.52) +
      " V-.22 L" +
      (len - 0.06) +
      " 0 L" +
      (len - 0.52) +
      " .22 V.085 H.12 Z",
  );
  svg.append(path);
  root.append(svg);
}
