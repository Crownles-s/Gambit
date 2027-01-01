const branch = () => ({ count: 0, next: new Map(), games: 0, points: 0 });
export function lineTree(lines, personal = false) {
  const root = branch();
  for (const row of lines) {
    if (personal && !row.versusBot) continue;
    const tokens = row.pgn
      .replace(/^\[.*$/gm, "")
      .trim()
      .split(/\s+/);
    let node = root;
    for (const move of tokens) {
      if (/^\d+\.+$/.test(move)) continue;
      if (!move || ["1-0", "0-1", "1/2-1/2", "*"].includes(move)) break;
      if (!node.next.has(move)) node.next.set(move, branch());
      node = node.next.get(move);
      node.count++;
      if (personal) {
        node.games++;
        node.points +=
          row.outcome === "Win" ? 1 : row.outcome === "Draw" ? 0.5 : 0;
      }
    }
  }
  return root;
}
export function continuations(book, archive, history) {
  for (const san of history) {
    book = book?.next.get(san);
    archive = archive?.next.get(san);
  }
  const choices = new Set([
    ...(book?.next.keys() || []),
    ...(archive?.next.keys() || []),
  ]);
  return Array.from(choices, (san) => ({
    san,
    count: book?.next.get(san)?.count || 0,
    games: archive?.next.get(san)?.games || 0,
    points: archive?.next.get(san)?.points || 0,
  })).sort(
    (a, b) =>
      b.count - a.count || b.games - a.games || a.san.localeCompare(b.san),
  );
}

// Reuse the catalogue's SAN prefix tree. Apply only a bounded preference:
// deeper tactics, tablebases and proven mates still choose the move.
const catalogues=new WeakMap();
export function openingPreferences(rows, archive, history, moves, color,learn85=false) {
  if(history.length>=20)return {};
  if(!catalogues.has(rows))catalogues.set(rows,lineTree(rows));
  const personal=lineTree(archive.filter(r=>r.side===(color==="w"?"b":"w") &&
    typeof r.pgn==="string" && !r.pgn.includes("[FEN ")),true);
  const choices=continuations(catalogues.get(rows),personal,history);
  const result={};
  for(const {san,count,games,points} of choices){
    const move=moves.find(m=>m.san===san);
    if(!move)continue;
    // Archive points are the human opponent's. Shrink small samples toward 50%.
    const experience=(games-2*points)/(games+4);
    result[move.lan]=Math.min(0.42,Math.log1p(count)*0.06)+0.85*experience;
  }
  if(learn85){
    // Additional weight for recent reviewed opening failures, capped so
    // a tactical refutation always takes priority over the archive.
    const repeated=new Map();
    for(const game of archive.slice(0,40)){
      if(!game.versusBot||game.side===color||!game.review||game.pgn.includes("[FEN "))continue;
      const line=game.pgn.replace(/^\[.*$/gm,"").trim().split(/\s+/).filter(s=>!/^\d+\.+$/.test(s));
      if(!history.every((m,i)=>line[i]===m))continue;
      const move=moves.find(m=>m.san===line[history.length]);
      if(!move)continue;
      const row=repeated.get(move.lan)??{n:0,score:0};
      row.n++;
      row.score+=game.outcome==="Win"?-1:game.outcome==="Loss"?1:0;
      repeated.set(move.lan,row);
    }
    for(const [lan,r] of repeated)if(r.n>=2)
      result[lan]=(result[lan]??0)+.35*r.score/(r.n+3);
  }
  return result;
}
