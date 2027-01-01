import { probe } from "./endings.js";

const distance = (a,b) => Math.max(Math.abs((a&7)-(b&7)),Math.abs((a>>4)-(b>>4)));
const parity = s => ((s&7)+(s>>4))&1;

export function materialCount(board) {
  let count = 0;
  for (let s=0;s<120;s++) {
    if (s&8) { s+=7; continue; }
    if (board._board[s]) count++;
  }
  return count;
}

// Called after terminal checks. Tablebase values must never look like a forced mate.
export function endingScore(board, count, ply) {
  if (count>4) return null;
  const result = probe(board);
  if (result) return !result.winner ? 0 :
    (result.winner===board.turn()?1:-1)*(20000-result.plies-ply);
  if (count!==4) return null;
  // Wrong bishop and rook pawn against a bare king already in the corner.
  let bishop, pawn;
  for(let s=0;s<120;s++){
    if(s&8){s+=7;continue;}
    if(board._board[s]?.type==="b") bishop=s;
    if(board._board[s]?.type==="p") pawn=s;
  }
  if (bishop===undefined || pawn===undefined || ![0,7].includes(pawn&7)) return null;
  const side=board._board[pawn].color, goal=(pawn&7)+(side==="w"?0:112);
  return board._board[bishop].color===side && parity(bishop)!==parity(goal) &&
    board._kings[side==="w"?"b":"w"]===goal ? 0 : null;
}

export function endingBonus(board) {
  let score=0;
  const squares=board._board;
  for(let s=0;s<120;s++){
    if(s&8){s+=7;continue;}
    const p=squares[s];
    if(!p) continue;
    const us=p.color, enemy=us==="w"?"b":"w", sign=us===board.turn()?1:-1;
    const k=board._kings[us], other=board._kings[enemy];
    if(p.type==="p"){
      const step=us==="w"?-16:16, next=s+step;
      const goal=(s&7)+(us==="w"?0:112);
      let passed=true;
      for(let j=next;!(j&0x88);j+=step){
        for(const d of [-1,0,1])
          if(squares[j+d]?.type==="p"&&squares[j+d].color===enemy) passed=false;
      }
      if(passed){
        score+=sign*5*(distance(other,next)-distance(k,next));
        if(!squares[next] && distance(s,goal)<=2 && distance(k,next)<=1)
          score+=sign*30;
      }
    } else if(p.type==="r"){
      if((s>>4)===(us==="w"?1:6) && (other>>4)===(us==="w"?0:7))score+=sign*28;
    } else if(p.type==="n"||p.type==="b"){
      score+=sign*(14-3*distance(s,other));
    }
  }
  return Math.max(-90,Math.min(90,score));
}

// Prefetch a bounded number of child positions through the desktop Fathom
// bridge. Never change the live board or query the network.
export async function childTables(board, lookup, maxMs=45) {
  if(typeof globalThis.gambitProbe!=="function" || materialCount(board)>8) return;
  const copy=new board.constructor(board.fen()), scores={};
  const deadline=performance.now()+maxMs;
  let left=4;
  for(const move of copy.moves({verbose:true})){
    if(!move.captured)continue;
    if(!left-- || performance.now()>=deadline)break;
    copy.move(move);
    let timer;
    try {
      const result=await Promise.race([lookup(copy),new Promise(resolve=>{
        timer=setTimeout(resolve,Math.max(0,deadline-performance.now()));
      })]);
      if(result?.local) scores[move.lan]=result.label==="Win"?20000:result.label==="Loss"?-20000:0;
    } finally {clearTimeout(timer);copy.undo();}
  }
  return scores;
}
