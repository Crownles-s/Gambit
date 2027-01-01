const reviewed = item => Number.isSafeInteger(item?.attempts) && item.attempts>0 &&
  item.attempts<=1000000 && Number.isSafeInteger(item.clean) && item.clean>=0 && item.clean<=item.attempts;
const due = (item,now) => item?.correction && (!reviewed(item) || !Number.isFinite(item.due) || item.due<=now);
// Include the halfmove clock because endgame move values can depend on it.
export const position = (game) => game.fen().split(" ").slice(0, 5).join(" ");
const frequency = (item) =>
  item?.correction
    ? Number.isSafeInteger(item.repeats) && item.repeats > 0
      ? Math.min(item.repeats, 1000000)
      : 1
    : 0;
const severity = (item) =>
  item?.mateError === true
    ? 1000
    : Number.isSafeInteger(item?.lossCp)
      ? Math.min(999, Math.max(0, item.lossCp))
      : 0;
const priority = (item) =>
  item?.correction ? frequency(item) + severity(item) / 100 : 0;
const capacity = 2048;
export class Lessons {
  constructor(rows) {
    this.records = new Map();
    if (Array.isArray(rows)) {
      for (const item of rows.slice(-capacity)) {
        if (
          typeof item?.fen === "string" &&
          item.fen.length < 110 &&
          /^[a-h][1-8][a-h][1-8][nbrq]?$/.test(item.move) &&
          Number.isInteger(item.depth) &&
          Number.isFinite(item.nodes)
        )
          this.records.set(item.fen, item);
      }
    }
  }
  lookup(game) {
    const item = this.records.get(position(game));
    return item &&
      game.moves({ verbose: true }).some((m) => m.lan === item.move)
      ? item.move
      : null;
  }
  correction(game, refuted = []) {
    const entry = this.records.get(position(game));
    if (!entry?.correction || refuted.includes(entry.move)) return null;
    const moves = game.moves({ verbose: true });
    const match = moves.find(m => m.lan === entry.move);
    if (!match) return null;
    if (match.san.endsWith("#")) return match.lan;
    if (moves.some(m => m.san.endsWith("#"))) return null;
    // A shallow search might never have visited this saved line.
    game.move(match);
    try {
      return game.moves().some(san => san.endsWith("#")) ? null : match.lan;
    } finally {
      game.undo();
    }
  }
  learn(game, result) {
    const { move, depth, nodes, full } = result;
    if (
      !Number.isInteger(depth) ||
      depth < 4 ||
      !Number.isFinite(nodes) ||
      nodes < 1 ||
      !game.moves({ verbose: true }).some((m) => m.lan === move)
    )
      return false;
    const old = this.records.get(position(game));
    if (result.correction === true && old?.correction && old.move === move) {
      old.repeats = frequency(old) + 1;
      if (result.mateError === true) old.mateError = true;
      else if (severity(result) > severity(old)) old.lossCp = severity(result);
      this.accept({ ...result, fen: old.fen });
      return true;
    }
    return this.accept({
      fen: position(game),
      move,
      depth,
      nodes,
      full,
      correction: result.correction === true,
      lossCp: result.lossCp,
      mateError: result.mateError,
      replaces: result.replaces,
    });
  }
  accept({
    fen,
    move,
    depth,
    nodes,
    full,
    correction = false,
    replaces,
    lossCp,
    mateError,
    repeats, attempts, clean, streak, due, phase,
  }) {
    const old = this.records.get(fen);
    if (
      old?.correction &&
      !correction &&
      old.move !== move &&
      depth <= old.depth + 2
    )
      return false;
    correction = correction || !!(old?.correction && old.move === move);
    const same = old?.move === move;
    const impact = Math.max(
      same ? severity(old) : 0,
      severity({ lossCp, mateError }),
    );
    const count = Math.max(
      same ? frequency(old) : 0,
      frequency({ correction, repeats }),
    );
    if(same && old?.correction && reviewed(old))correction=true;
    const metadata = correction
      ? {
          ...(impact === 1000
            ? { mateError: true }
            : impact
              ? { lossCp: impact }
              : {}),
          ...(count > 1 ? { repeats: count } : {}),
        }
      : {};
    if (old && correction && !old.correction && old.move === move) {
      Object.assign(old, metadata);
      old.correction = true;
      return true;
    }
    if (
      old &&
      !(correction && replaces === old.move) &&
      !(
        correction &&
        !old.correction &&
        old.move !== move &&
        depth + 2 >= old.depth
      ) &&
      (old.depth > depth ||
        (old.depth === depth &&
          (old.full !== full ? old.full : old.nodes >= nodes)))
    )
      return false;
    if (same && old?.correction && reviewed(old) && !reviewed({attempts,clean})) {
      ({attempts,clean,streak,due,phase}=old);
      correction=true;
    }
    this.records.delete(fen);
    this.records.set(fen, {
      fen,
      move,
      depth,
      nodes,
      full,
      correction,
      ...metadata,
      ...(correction && reviewed({attempts,clean}) ? {attempts,clean,streak,due,phase} : {}),
    });
    if (this.records.size > capacity) {
      // Protect recurring and costly errors before comparing depth.
      let victim;
      for (const item of this.records.values())
        if (
          !victim ||
          priority(item) < priority(victim) ||
          (priority(item) === priority(victim) && item.depth < victim.depth)
        )
          victim = item;
      this.records.delete(victim.fen);
      if (victim.fen === fen) return false;
    }
    return true;
  }
  // Record the engine choice before correction. Stored answers never override
  // tactical search. Only count each attempt once per scheduled review.
  review(game, move, phase, now=Date.now()) {
    const row=this.records.get(position(game));
    if(!due(row,now) || !game.moves({verbose:true}).some(m=>m.lan===move))return false;
    if(!reviewed(row)){row.attempts=0;row.clean=0;}
    if(row.attempts>=1000000)return false;
    const hit=move===row.move;
    row.attempts++;
    row.clean+=Number(hit);
    row.streak=hit ? Math.min(5,(Number.isInteger(row.streak) && row.streak>=0?row.streak:0)+1) : 0;
    row.due=now+[1/24,1,3,7,14,30][row.streak]*86400000;
    row.phase=phase;
    return true;
  }
  scheduledExamples(now=Date.now()){
    const scheduled=this.reviewQueue(now);
    const other=this.curriculum(capacity).filter(r=>!scheduled.includes(r) && (!r.correction || !reviewed(r) || due(r,now)));
    return [...other.slice(-(96-scheduled.length)),...scheduled];
  }
  progress() {
    const counts={Opening:[0,0],Middle:[0,0],Ending:[0,0]};
    for(const row of this.records.values()){
      if(!row.correction || !reviewed(row) || !Object.hasOwn(counts,row.phase))continue;
      counts[row.phase][0]+=row.clean;
      counts[row.phase][1]+=row.attempts;
    }
    return Object.entries(counts).filter(([,v])=>v[1])
      .map(([phase,[hits,n]])=>phase+" "+hits+"/"+n).join(" · ");
  }
  reviewQueue(now=Date.now()){
    return this.list().filter(r=>due(r,now)).sort((a,b)=>
      (priority(b)+Number(b.streak===0)*2)-(priority(a)+Number(a.streak===0)*2)).slice(0,16);
  }
  curriculum(limit = 96) {
    // Stable ordering keeps newer lessons last among equally frequent mistakes.
    return this.list()
      .sort((a, b) => priority(a) - priority(b))
      .slice(-limit);
  }
  costly() {
    return this.list().filter(
      (item) => item.correction && severity(item) >= 300,
    ).length;
  }
  recurring() {
    return this.list().filter((item) => frequency(item) > 1).length;
  }
  list() {
    return [...this.records.values()];
  }
}

// Verify a backup independently before merging any entries into local storage.
export async function importLessons(doc, Chess) {
  if (
    doc?.format !== "gambit-lessons-v1" ||
    !Array.isArray(doc.examples) ||
    doc.examples.length > capacity
  )
    throw Error("Invalid backup");
  const result = new Lessons([]);
  for (const [i, entry] of doc.examples.entries()) {
    const { fen, move, nodes, depth, full } = entry;
    if (
      typeof fen !== "string" ||
      fen.length > 110 ||
      !/^[a-h][1-8][a-h][1-8][nbrq]?$/.test(move) ||
      typeof full !== "boolean" ||
      !Number.isSafeInteger(nodes) ||
      nodes < 1 ||
      !Number.isInteger(depth) ||
      depth < 4 ||
      depth > 255
    )
      throw Error("Invalid lesson");
    const pos = new Chess(fen + " 1");
    if (
      position(pos) !== fen ||
      !result.learn(pos, {
        move,
        depth,
        nodes,
        full,
        correction: entry.correction === true,
      })
    )
      throw Error("Invalid position");
    if (entry.correction === true) {
      const saved = result.records.get(fen);
      if(reviewed(entry) && ["Opening","Middle","Ending"].includes(entry.phase) &&
          Number.isSafeInteger(entry.due) && Number.isInteger(entry.streak) && entry.streak>=0 && entry.streak<=5)
        Object.assign(saved,{attempts:entry.attempts,clean:entry.clean,due:entry.due,streak:entry.streak,phase:entry.phase});
      if (frequency(entry) > 1) saved.repeats = frequency(entry);
      if (entry.mateError === true) saved.mateError = true;
      else if (severity(entry)) saved.lossCp = severity(entry);
    }
    if (i % 32 === 31) await new Promise((resolve) => setTimeout(resolve, 0));
  }
  return result;
}
