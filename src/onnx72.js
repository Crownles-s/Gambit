import { encodeValue } from "./value56.js";
import { mapsFor, networks, policyMaps } from "./policy72.js";

// Run one batch for the current position and up to four forcing continuations.
// Classic workers resolve relative URLs against a blob, so the host supplies
// the local asset directory. The portable HTML uses the scalar implementation.
export function policyBatch(board) {
  const rows = [];
  function add() {
    rows.push({ key:board.hash(), active:encodeValue(board).active.filter(x => x<768) });
  }
  add();
  for (const move of board._moves()) {
    if (!move.captured && !move.promotion) continue;
    board._makeMove(move);
    try { add(); } finally { board._undoMove(); }
    if (rows.length === 5) break;
  }
  return rows;
}

export function batchInputs(rows) {
  const input = new Float32Array(rows.length*768);
  rows.forEach(({active},i) => {
    for (const x of active) input[i*768+x] = 1;
  });
  return input;
}

let loading, busy = false, disabled = false;
async function setup(base) {
  const path = new URL("ort.webgpu.bundle.min.mjs",base).href;
  const ort = await import(/* @vite-ignore */ path);
  ort.env.logLevel = "error";
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = { wasm:new URL("ort-wasm-simd-threaded.jsep.wasm",base).href };
  const sessions = new Map();
  return async (rows, version) => {
    const first = !sessions.has(version);
    if (first) {
      const session = await ort.InferenceSession.create(new URL("policy"+version+".onnx",base).href,
        { executionProviders:["webgpu"] });
      sessions.set(version,session);
    }
    const input = new ort.Tensor("float32", batchInputs(rows), [rows.length,12,8,8]);
    const {policy} = await sessions.get(version).run({board:input});
    try {
      const values = policy.data;
      if (values.length !== 128*rows.length || !values.every(Number.isFinite)) throw Error("Invalid policy");
      if (first) {
        const ref = policyMaps(networks[version], rows[0].active);
        if (ref.some((x,i) => Math.abs(values[i]-x)>0.002)) throw Error("GPU policy mismatch");
      }
      rows.forEach(({key},i) => mapsFor(key,version,() => values.slice(i*128,(i+1)*128)));
    } finally {
      input.dispose();
      policy.dispose();
    }
  };
}

export async function prefetchPolicy(board, base, tactics, timeout) {
  if (!base || disabled || busy || !globalThis.navigator?.gpu || timeout <= 0) return false;
  busy = true;
  const rows = policyBatch(board);
  loading ??= setup(base);
  const work = loading.then(async run => {
    await run(rows,72);
    if (tactics) await run(rows,73);
    return true;
  }).catch(error => {
    console.warn("ONNX acceleration unavailable, using CPU policy", error);
    disabled = true;
    return false;
  }).finally(() => { busy = false; });
  let timer;
  try {
    return await Promise.race([work, new Promise(resolve => {
      timer = setTimeout(() => resolve(false), timeout);
    })]);
  } finally { clearTimeout(timer); }
}
