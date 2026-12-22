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
  root.replaceChildren();
  for (let i = 0; i < 64; i++) {
    const j = flip ? 63 - i : i;
    const sq = "abcdefgh"[j % 8] + (8 - (j >> 3));
    const btn = document.createElement("button"),
      piece = board.get(sq);
    btn.className = "cell" + (((j % 8) + (j >> 3)) % 2 ? " dark" : "");
    btn.dataset.square = sq;
    btn.setAttribute(
      "aria-label",
      sq +
        (piece
          ? " " +
            (piece.color === "w" ? "White " : "Black ") +
            pieces[piece.type]
          : ""),
    );
    if (selected === sq) btn.classList.add("chosen");
    if ([last?.to, last?.from].includes(sq)) btn.classList.add("last");
    if (legal.some((m) => m.to === sq)) btn.classList.add("target");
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
    btn.onclick = () => pick(sq);
    root.append(btn);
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
