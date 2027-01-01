// Same operation order as Accumulator.evaluate. One call per evaluation,
// no memory growth and no floating-point reassociation or quantization.
function section(id, body) {
  return [id, ...size(body.length), ...body];
}
function size(n) {
  return n<128 ? [n] : [128|(n&127),...size(n>>>7)];
}
function kernel(width) {
  // f64 result, i32 byte offset, f64 activation. Layout is width i32 sums
  // followed by width f64 biases and width f64 output weights.
  const code=[
    2,1,0x7f,1,0x7c,
    0x03,0x40,
    0x20,1,0x41,1,0x74,0x2b,3,...size(width*4),
    0x20,1,0x28,2,0,0xb7,
    0x41,0x80,0x20,0xb7,0xa3,0xa0, // bias + sum/4096
    0x41,0,0xb7,0xa5,0x41,1,0xb7,0xa4,0x21,2,
    0x20,0,0x20,1,0x41,1,0x74,0x2b,3,...size(width*12),
    0x20,2,0xa2,0x20,2,0xa2,0xa0,0x21,0,
    0x20,1,0x41,4,0x6a,0x22,1,0x41,...size(width*4),0x49,0x0d,0,
    0x0b,0x20,0,0x0b,
  ];
  return new WebAssembly.Module(Uint8Array.from([
    0,97,115,109,1,0,0,0,
    ...section(1,[1,0x60,1,0x7c,1,0x7c]),
    ...section(3,[1,0]),...section(5,[1,0,1]),
    ...section(7,[2,1,109,2,0,1,102,0,0]),
    ...section(10,[1,...size(code.length),...code]),
  ]));
}
const runtimes=new WeakMap();
export function fastOutput(net) {
  const width=net.bias.length;
  if(width!==512 && width!==1024) return null;
  if(!runtimes.has(net)){
    try {
      const {m,f}=new WebAssembly.Instance(kernel(width)).exports;
      const work=new Int32Array(m.buffer,0,width);
      new Float64Array(m.buffer,width*4,width).set(net.bias);
      new Float64Array(m.buffer,width*12,width).set(net.head);
      runtimes.set(net,(row,offset,result)=>{
        work.set(row.subarray(offset,offset+width));
        return f(result);
      });
    } catch { runtimes.set(net,null); }
  }
  return runtimes.get(net);
}

// Two 32-bit halves avoid BigInt allocations. Convert set bits back to
// chess.js 0x88 indices. The caller checks king safety before accepting a move.
const index=s=>(s>>4)*8+(s&7);
const raw=i=>i+(i&56);
const diagonal=[-17,-15,15,17], straight=[-16,-1,1,16];
const all=[...diagonal,...straight];
function masks(deltas){
  return Array.from({length:64},(_,i)=>{
    const pair=[0,0];
    for(const d of deltas){
      const s=raw(i)+d;
      if(!(s&0x88))pair[index(s)>>>5]|=1<<(index(s)&31);
    }
    return pair;
  });
}
const jumps={k:masks(all),n:masks([-33,-31,-18,-14,14,18,31,33])};
const rays={b:diagonal,r:straight,q:all};
export function quietMoves(board, pool, ply) {
  const slot=pool[ply]??={moves:[],reuse:[],own:[0,0]};
  const {moves,reuse,own}=slot;
  const color=board.turn(), squares=board._board;
  moves.length=0;
  own[0]=own[1]=0;
  for(let i=0;i<64;i++)if(squares[raw(i)]?.color===color) own[i>>>5]|=1<<(i&31);
  function add(from,to,piece,flags,captured,promotion){
    const m=reuse[moves.length]??={};
    m.color=color;m.piece=piece;m.from=from;m.to=to;
    m.flags=flags;m.captured=captured;m.promotion=promotion;
    moves.push(m);
  }
  for(let half=0;half<2;half++){
    for(let bits=own[half];bits;bits&=bits-1){
      const i=half*32+31-Math.clz32(bits&-bits), from=raw(i), p=squares[from].type;
      if(jumps[p]){
        for(let h=0;h<2;h++){
          for(let mask=jumps[p][i][h]&~own[h];mask;mask&=mask-1){
            const to=raw(h*32+31-Math.clz32(mask&-mask));
            add(from,to,p,squares[to]?2:1,squares[to]?.type);
          }
        }
      }else if(p==="p"){
        const step=color==="w"?-16:16, front=from+step;
        for(let d=-1;d<=1;d++){
          const to=front+d;
          if(to&0x88)continue;
          const target=squares[to];
          if(d && !target && to===board._epSquare){add(from,to,p,8,"p");continue;}
          if(d ? !target || target.color===color : !!target)continue;
          const flags=d?2:1;
          if(to<8||to>=112){
            for(const promo of "qrbn") add(from,to,p,flags|16,target?.type,promo);
          }else{
            add(from,to,p,flags,target?.type);
            if(!d && (from>>4)===(color==="w"?6:1) && !squares[front+step])
              add(from,front+step,p,4);
          }
        }
      }else{
        for(const step of rays[p]){
          for(let to=from+step;!(to&0x88);to+=step){
            const target=squares[to];
            if(target?.color!==color)add(from,to,p,target?2:1,target?.type);
            if(target)break;
          }
        }
      }
    }
  }
  // Castling is never searched in quiescence. A legal castle also implies
  // a legal one-square king move through the transit square.
  return moves;
}
