// One table per request. Entries are move-order hints only: bounds depend on
// the worker's path, reduction history and clock. A collision cannot prune a move.
export function sharedHints(threads) {
  if(threads<2 || typeof SharedArrayBuffer==="undefined" ||
    globalThis.crossOriginIsolated===false) return;
  try { return new Int32Array(new SharedArrayBuffer(16384*16)); }
  catch { return; }
}
export function publish(table,hash,move,depth) {
  if(!table || !move || depth<2)return;
  const start=Number(hash&16383n)*4, seq=Atomics.load(table,start);
  if(seq&1 || Atomics.compareExchange(table,start,seq,seq+1)!==seq)return;
  const lo=Number(BigInt.asIntN(32,hash)), hi=Number(BigInt.asIntN(32,hash>>32n));
  if(Atomics.load(table,start+1)!==lo || Atomics.load(table,start+2)!==hi ||
      (Atomics.load(table,start+3)>>>20)<=depth) {
    Atomics.store(table,start+1,lo);
    Atomics.store(table,start+2,hi);
    Atomics.store(table,start+3,(depth<<20)|move);
  }
  Atomics.store(table,start,seq+2);
}
export function suggestion(table,hash) {
  if(!table)return;
  const start=Number(hash&16383n)*4, seq=Atomics.load(table,start);
  if(!seq || seq&1 || Atomics.load(table,start+1)!==Number(BigInt.asIntN(32,hash)) ||
     Atomics.load(table,start+2)!==Number(BigInt.asIntN(32,hash>>32n)))return;
  const move=Atomics.load(table,start+3)&0xfffff;
  if(Atomics.load(table,start)===seq)return move;
}
export function allocate(cap, moves, check) {
  if(moves.length<=2)return 1;
  if(check || moves.length>30 || moves.filter(m=>m.captured||m.promotion).length>=3)return cap;
  return Math.min(2,cap);
}
