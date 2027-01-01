import model from "../models/hybrid80.json" with { type: "json" };
import { heads80, spatial80 } from "./hybrid80.js";
import { encodeValue } from "./value56.js";
import { evaluations } from "./evaluationCache.js";

// Each output square reads a short list of occupied input planes and
// offsets. Include the king areas and pawn attacks used during training.
export function sparse85(active) {
  const out = new Uint32Array(64 * 48),
    seen = new Set();
  function add(p, s) {
    const id = 64 * p + s;
    if (seen.has(id)) return;
    seen.add(id);
    for (let k = 0; k < 9; k++) {
      const x = (s & 7) + (k % 3) - 1,
        y = (s >> 3) + Math.floor(k / 3) - 1;
      if (x < 0 || x >= 8 || y < 0 || y >= 8) continue;
      const t = y * 8 + x,
        i = t * 48;
      out[i + ++out[i]] = 9 * p + 8 - k;
      if (p === 5 || p === 11) add(p === 5 ? 12 : 13, t);
      if (p === 0 && (k === 6 || k === 8)) add(14, t);
      if (p === 6 && (k === 0 || k === 2)) add(15, t);
    }
  }
  for (const v of active) if (v < 768) add(v >> 6, v & 63);
  return out;
}
// Pack each layer separately. Two signed 16-bit coefficients per word.
// Biases remain full precision. The CPU reference gates the first batch.
export function packed85(net) {
  const data = new Uint32Array(2 + 18432 / 2 + 128 + 1152 / 2 + 128);
  const floats = new Float32Array(data.buffer),
    shorts = new Int16Array(data.buffer);
  for (const [i, key, offset] of [
    [0, "stem", 2],
    [1, "spatial", 9346],
  ]) {
    const values = net[key + ".weight"];
    floats[i] = Math.max(...values.map(Math.abs)) / 32767 || 1;
    for (let j = 0; j < values.length; j++)
      shorts[offset * 2 + j] = Math.round(values[j] / floats[i]);
    floats.set(net[key + ".bias"], offset + values.length / 2);
  }
  return data;
}
const shader = `
@group(0) @binding(0) var<storage,read> cells:array<u32>;
@group(0) @binding(1) var<storage,read> weights:array<u32>;
fn coeff(base:u32,index:u32,layer:u32)->f32{
 let word=weights[base+index/2u];
 let shift=16u*(1u-index%2u);
 return f32(bitcast<i32>(word<<shift)>>16u)*bitcast<f32>(weights[layer]);
}
@group(0) @binding(2) var<storage,read_write> stem:array<f32>;
@group(0) @binding(3) var<storage,read_write> outputMap:array<f32>;
@compute @workgroup_size(128) fn first(@builtin(global_invocation_id) id:vec3u){
 let c=id.x%128u; let i=id.x/128u*48u;
 var sum=bitcast<f32>(weights[9218u+c]);
 for(var j=1u;j<=cells[i];j++){sum+=coeff(2u,c*144u+cells[i+j],0u);}
 stem[id.x]=max(0.0,sum);
}
@compute @workgroup_size(128) fn second(@builtin(global_invocation_id) id:vec3u){
 let c=id.x%128u; let s=i32(id.x/128u);
 var sum=bitcast<f32>(weights[9922u+c]);
 for(var k=0;k<9;k++){
   let x=s%8+k%3-1; let y=s/8%8+k/3-1;
   if(x>=0 && y>=0 && x<8 && y<8){
     sum+=stem[u32(s/64*64+y*8+x)*128u+c]*coeff(9346u,c*9u+u32(k),1u);
   }
 }
 outputMap[id.x]=max(0.0,sum+stem[id.x]);
}`;
let device,
  initializing,
  busy = false,
  disabled = false,
  calibrated = false;
async function prepare() {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter || adapter.isFallbackAdapter || adapter.info?.isFallbackAdapter)
    throw Error();
  const d = await adapter.requestDevice();
  d.lost.then(() => {
    disabled = true;
  });
  const module = d.createShaderModule({ code: shader });
  const pipelines = await Promise.all(
    ["first", "second"].map((entryPoint) =>
      d.createComputePipelineAsync({
        layout: "auto",
        compute: { module, entryPoint },
      }),
    ),
  );
  const data = packed85(model);
  const weights = d.createBuffer({
    size: data.byteLength,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });
  d.queue.writeBuffer(weights, 0, data);
  device = { d, weights, pipelines };
}
async function run(rows) {
  const { d, weights, pipelines } = device,
    U = GPUBufferUsage,
    size = rows.length * 8192 * 4;
  const resources = [];
  function buffer(bytes, usage) {
    const b = d.createBuffer({ size: bytes, usage });
    resources.push(b);
    return b;
  }
  try {
    const input = buffer(rows.length * 64 * 48 * 4, U.STORAGE | U.COPY_DST);
    rows.forEach(({ active }, i) =>
      d.queue.writeBuffer(input, i * 64 * 48 * 4, sparse85(active)),
    );
    const stem = buffer(size, U.STORAGE),
      output = buffer(size, U.STORAGE | U.COPY_SRC),
      read = buffer(size, U.COPY_DST | U.MAP_READ);
    const encoder = d.createCommandEncoder();
    pipelines.forEach((pipeline, i) => {
      const bindings = i ? [1, 2, 3] : [0, 1, 2];
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipeline);
      pass.setBindGroup(
        0,
        d.createBindGroup({
          layout: pipeline.getBindGroupLayout(0),
          entries: bindings.map((binding) => ({
            binding,
            resource: { buffer: [input, weights, stem, output][binding] },
          })),
        }),
      );
      pass.dispatchWorkgroups(rows.length * 64);
      pass.end();
    });
    encoder.copyBufferToBuffer(output, 0, read, 0, size);
    d.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const mapped = new Float32Array(read.getMappedRange());
    const results = rows.map((r, i) => {
      const map = mapped.slice(i * 8192, (i + 1) * 8192),
        mean = new Float32Array(128);
      for (let j = 0; j < map.length; j++) mean[j % 128] += map[j] / 64;
      return heads80(model, map, mean, 0);
    });
    read.unmap();
    return results;
  } finally {
    for (const b of resources) b.destroy();
  }
}
// Keep only compact policy maps and recompute the last two value features.
export async function batch85(board, ms) {
  if (disabled || busy || !globalThis.navigator?.gpu) return false;
  if (!device) {
    initializing ??= prepare().catch(() => {
      disabled = true;
    });
    await Promise.race([
      initializing,
      new Promise((resolve) => setTimeout(resolve, ms)),
    ]);
    if (!device) return false;
  }
  const start = performance.now(),
    rows = [];
  const collect = () =>
    rows.push({ key: board.hash(), active: encodeValue(board).active });
  collect();
  for (const m of board
    .moves({ verbose: true })
    .sort((a, b) => Number(!!b.captured) - Number(!!a.captured))
    .slice(0, 4)) {
    board.move(m);
    try {
      collect();
    } finally {
      board.undo();
    }
  }
  busy = true;
  let timer;
  try {
    const work = run(rows).finally(() => {
      busy = false;
    });
    const result = await Promise.race([
      work,
      new Promise((resolve) => {
        timer = setTimeout(resolve, ms);
      }),
    ]);
    if (!result) {
      disabled = true;
      return false;
    }
    const elapsed = performance.now() - start;
    if (!calibrated) {
      const before = performance.now();
      const ref = spatial80(model, rows[0].active, 0);
      if (
        elapsed > Math.max(2, (performance.now() - before) * rows.length * 2) ||
        !ref.maps.every((v, i) => Math.abs(v - result[0].maps[i]) < 0.01) ||
        !ref.wdl.every((v, i) => Math.abs(v - result[0].wdl[i]) < 0.001)
      ) {
        disabled = true;
        return false;
      }
      calibrated = true;
    }
    for (const [i, row] of rows.entries()) {
      const { maps, wdl } = result[i];
      if (!maps.every(Number.isFinite) || !wdl.every(Number.isFinite)) continue;
      evaluations.read(row.key, "batch85", () => (value) => {
        const w = model["wdl.weight"];
        const p = wdl.map(
          (v, j) =>
            v *
            Math.exp(
              value * w[130 * j + 128] + Math.abs(value) * w[130 * j + 129],
            ),
        );
        const total = p[0] + p[1] + p[2];
        return { maps, wdl: p.map((v) => v / total) };
      });
    }
    return true;
  } catch {
    disabled = true;
    return false;
  } finally {
    clearTimeout(timer);
  }
}
