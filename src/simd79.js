// Tiny self-contained WebAssembly SIMD kernel. One fixed 512-lane add or
// subtract per perspective. No fetch, toolchain or native addon at runtime.
const encoded = (n) => n<128 ? [n] : [(n&127)|128,...encoded(n>>>7)];
const section = (id,bytes) => [id,...encoded(bytes.length),...bytes];
function body(op) {
  const bytes = [
    1,1,0x7f, // local 2: byte offset
    0x03,0x40, // loop
    0x20,0, 0x20,2, 0x6a, // destination + offset
    0x20,0, 0x20,2, 0x6a, 0xfd,0,4,0, // v128.load
    0x20,1, 0x20,2, 0x6a, 0xfd,0,4,0,
    0xfd,...encoded(op), 0xfd,11,4,0, // i32x4.add/sub, v128.store
    0x20,2, 0x41,16, 0x6a, 0x22,2, // offset += 16
    0x41,0x80,0x10, 0x49, 0x0d,0, // repeat while offset < 2048
    0x0b,0x0b,
  ];
  return [...encoded(bytes.length),...bytes];
}
function kernel() {
  const bytes = Uint8Array.from([
    0,97,115,109,1,0,0,0,
    ...section(1,[1,0x60,2,0x7f,0x7f,0]),
    ...section(3,[2,0,0]),
    ...section(5,[1,0,25]),
    ...section(7,[3,1,109,2,0,1,97,0,0,1,115,0,1]),
    ...section(10,[2,...body(0xae),...body(0xb1)]),
  ]);
  if (!WebAssembly.validate(bytes)) return null;
  return new WebAssembly.Instance(new WebAssembly.Module(bytes)).exports;
}
let instance, source;
export function vectorUpdates(embedding) {
  if (instance===undefined) {
    try { instance=kernel(); } catch { instance=null; }
  }
  if (!instance || embedding.length!==768*512) return null;
  const {m,a,s} = instance;
  const memory = new Int32Array(m.buffer), work = memory.subarray(0,1025);
  return (row,white,black,sign) => {
    if (source!==embedding) {
      memory.set(embedding,1028);
      source=embedding;
    }
    work.set(row);
    const apply = sign===1 ? a : s;
    apply(0,(1028+white)*4);
    apply(2048,(1028+black)*4);
    row.set(work);
  };
}
