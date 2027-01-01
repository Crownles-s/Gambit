// Structure, defended outposts, pressure on the king ring and overloaded
// defenders. Bound compensation so material and tactical search stay decisive.
const value={p:1,n:3,b:3,r:5,q:9,k:20};
export function pressure(board,pieces) {
  if(pieces<7)return 0;
  const squares=board._board;
  let bonus=0;
  for(const color of ["w","b"]){
    const white=color==="w", enemy=white?"b":"w", step=white?-16:16;
    const king=board._kings[color], sign=color===board.turn()?1:-1;
    let safety=0, score=0, bishops=0, targets=0, last=-1;
    for(const d of [-1,0,1]){
      const front=king+step+d;
      if(front&0x88)continue;
      const shield=squares[front];
      if(shield?.type==="p" && shield.color===color)continue;
      if(board._attacked(enemy,front))safety+=12;
      if(shield?.type==="p" && shield.color!==color)safety+=9;
    }
    for(let s=0;s<120;s++){
      if(s&8){s+=7;continue;}
      const p=squares[s];
      if(p?.color!==color || p.type==="k")continue;
      if(p.type==="b")bishops++;
      const defendedByPawn=[-1,1].some(d=>{
        const ally=squares[s-step+d];
        return ally?.type==="p" && ally.color===color;
      });
      if(p.type==="p"){
        if(!defendedByPawn && squares[s+step] && board._attacked(enemy,s))score-=9;
        continue;
      }
      if((p.type==="n" || p.type==="b") && defendedByPawn &&
          (white?s<64:s>=64)){
        let weak=true;
        for(let j=s+step;!(j&0x88);j+=step)
          for(const d of [-1,1])if(squares[j+d]?.type==="p" && squares[j+d].color===enemy)weak=false;
        if(weak)score+=p.type==="n"?28:15;
      }
      if(!defendedByPawn && board._attacked(enemy,s)){
        const defenders=board._attacked(color,s,true);
        if(!defenders.length)score-=value[p.type]*4;
        else if(defenders.length===1){
          if(defenders[0]===last)targets++;
          last=defenders[0];
        }
      }
    }
    score-=targets*18;
    if(pieces>12)score-=safety;
    if(bishops===2 && pieces<=18)score+=14;
    bonus+=sign*score;
  }
  return Math.max(-85,Math.min(85,bonus));
}
