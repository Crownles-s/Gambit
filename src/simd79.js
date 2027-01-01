// Tiny self-contained WebAssembly SIMD kernel. One fixed-width add or
// subtract per perspective. No fetch, toolchain or native addon at runtime.
const encoded = (n) => n<128 ? [n] : [(n&127)|128,...encoded(n>>>7)];
const section = (id,bytes) => [id,...encoded(bytes.length),...bytes];
function body(op,width) {
  const bytes = [
    1,1,0x7f, // local 2: byte offset
    0x03,0x40, // loop
    0x20,0, 0x20,2, 0x6a, // destination + offset
    0x20,0, 0x20,2, 0x6a, 0xfd,0,4,0, // v128.load
    0x20,1, 0x20,2, 0x6a, 0xfd,0,4,0,
    0xfd,...encoded(op), 0xfd,11,4,0, // i32x4.add/sub, v128.store
    0x20,2, 0x41,16, 0x6a, 0x22,2, // offset += 16
    0x41,...encoded(width*4), 0x49, 0x0d,0, // repeat for the whole row
    0x0b,0x0b,
  ];
  return [...encoded(bytes.length),...bytes];
}
function kernel(width) {
  const bytes = Uint8Array.from([
    0,97,115,109,1,0,0,0,
    ...section(1,[1,0x60,2,0x7f,0x7f,0]),
    ...section(3,[2,0,0]),
    ...section(5,[1,0,1+width*768*4/65536]),
    ...section(7,[3,1,109,2,0,1,97,0,0,1,115,0,1]),
    ...section(10,[2,...body(0xae,width),...body(0xb1,width)]),
  ]);
  if (!WebAssembly.validate(bytes)) return null;
  return new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
}
const kernels = new WeakMap();
export function vectorUpdates(embedding) {
  const width=embedding.length/768;
  if(width!==512 && width!==1024)return null;
  if(!kernels.has(embedding)){
    try {
      const {m,a,s}=kernel(width);
      const memory=new Int32Array(m.buffer), work=memory.subarray(0,width*2+1);
      const base=width*2+4;
      memory.set(embedding,base);
      const update=(row,white,black,sign)=>{
        if(row!==work)work.set(row);
        const apply=sign===1?a:s;
        apply(0,(base+white)*4);
        apply(width*4,(base+black)*4);
        if(row!==work)row.set(work);
      };
      // Accumulate all removals and additions for one move in WASM.
      if(width===1024)update.work=work;
      kernels.set(embedding,update);
    } catch { kernels.set(embedding,null); }
  }
  return kernels.get(embedding);
}
