// Worker-local only. Require the complete played prefix, since a transposition
// can have a different repetition history even with the same board hash.
export class SearchSession {
  reset() {
    this.root = this.line = this.identity = undefined;
  }
  follow(line, identity) {
    if (!this.root || identity !== this.identity ||
        this.line.some((m,i) => line[i] !== m)) return;
    let node = this.root;
    for (let i = this.line.length; i < line.length; i++) {
      node = node.children?.find(c => c.move.lan === line[i]);
      if (!node) return;
    }
    return node;
  }
  capture(root, line, identity) {
    this.root = root;
    this.line = line.slice();
    this.identity = identity;
  }
  prediction(move) {
    const edge = this.root?.children?.find(c => c.move.lan === move);
    return edge?.children?.reduce((a,b) =>
      a.n > b.n || (a.n === b.n && a.prior > b.prior) ? a : b)?.move.lan;
  }
}

// Rebuild root priors and legal move objects on every turn. Retain only
// descendants actually visited along this line. Bound tree growth per worker.
export function inherit(root, prior) {
  if (!prior?.children || prior.n > 2048) return 0;
  let reused = 0;
  for (const edge of root.children) {
    const old = prior.children.find(c => c.move.lan === edge.move.lan);
    if (!old?.n) continue;
    const { move, prior: probability } = edge;
    Object.assign(edge, old, { move, prior:probability });
    reused += old.n;
  }
  root.n += reused;
  return reused;
}
