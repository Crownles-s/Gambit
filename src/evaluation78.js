import gates from "../models/fusion76.json" with {type:"json"};

// The two gates were fitted on distinct NNUE outputs with identical labels.
// Scores are relative to the player to move. Keep forced outcomes outside fusion.
export function secondShare(local, second, neural, large) {
  const w = gates[large ? 77 : 76];
  const unit = x => Math.min(2,Math.abs(x)/400);
  const z = w[0]+w[1]*unit(local)+w[2]*unit(second-local)+
    w[3]*unit(local-neural)+w[4]*unit(second-neural);
  return 0.15+0.7/(1+Math.exp(-z));
}

const distance = (a,b) => Math.max(Math.abs((a&7)-(b&7)),Math.abs((a>>4)-(b>>4)));

// Opening development and the square of the pawn. Only reward an unobstructed
// runner when the opponent has no pieces with which to stop it.
export function phaseAdjustment(board) {
  const squares = board._board;
  let white = 0, black = 0, count = 0, score = 0;
  for (let i=0;i<120;i++) {
    if (i&8) { i+=7; continue; }
    const p = squares[i];
    if (!p) continue;
    count++;
    if (p.type !== "p" && p.type !== "k") {
      if (p.color==="w") white++; else black++;
    }
  }
  if (count >= 26) {
    for (const side of ["w","b"]) {
      const home = side==="w"?112:0, sign = side==="w"?1:-1;
      let idle = 0;
      for (const f of [1,2,5,6]) {
        const piece = squares[home+f];
        if (piece?.color===side && piece.type===(f===1 || f===6 ? "n":"b")) idle++;
      }
      score -= sign*idle*11;
      if (idle>=3 && squares[home+3]?.type!=="q") score-=sign*12;
      if ([home+2,home+6].includes(board._kings[side])) score+=sign*20;
    }
  } else if (count<=12) {
    for (let i=0;i<120;i++) {
      if (i&8) { i+=7; continue; }
      const p = squares[i];
      if (p?.type!=="p") continue;
      const sign = p.color==="w"?1:-1, enemy = sign===1?"b":"w";
      let passed=true, clear=true;
      for (let j=i-sign*16; !(j&0x88); j-=sign*16) {
        if (squares[j]) clear=false;
        for (const d of [-1,0,1])
          if (squares[j+d]?.color===enemy && squares[j+d].type==="p") passed=false;
      }
      if (!passed) continue;
      const goal = (i&7)+(sign===1?0:112);
      const steps = Math.min(5,distance(i,goal));
      if (clear && !(sign===1?black:white) &&
          distance(board._kings[enemy],goal)>steps-Number(board.turn()===p.color))
        score += sign*(90-10*steps);
      // Friendly rooks behind a passed pawn keep protecting it as it advances.
      for (let j=i+sign*16; !(j&0x88); j+=sign*16) {
        if (!squares[j]) continue;
        if (squares[j].type==="r") score += squares[j].color===p.color ? sign*20 : -sign*15;
        break;
      }
    }
  }
  return (board.turn()==="w"?1:-1)*Math.max(-100,Math.min(100,score));
}
