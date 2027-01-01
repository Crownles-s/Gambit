import weights from "../models/spatial34.json" with { type: "json" };
import { planes, finish, spatial } from "./distilled.js";
// One invocation per output square and channel. Layers have separate buffers.
function shader(channels) {
  return `
 @group(0) @binding(0) var<storage, read> inputData:array<f32>;
 @group(0) @binding(1) var<storage, read> params:array<f32>;
 @group(0) @binding(2) var<storage, read_write> outputData:array<f32>;
 @compute @workgroup_size(64)
 fn main(@builtin(global_invocation_id) id:vec3<u32>){
   let i=i32(id.x);
   let c=i/64;
   var s=params[c];
   for(var j=0;j<${channels};j++){
    for(var k=0;k<9;k++){
     let x=i%8+k%3-1;
     let y=i%64/8+k/3-1;
     if(x>=0 && x<8 && y>=0 && y<8){
      s+=params[8+(c*${channels}+j)*9+k]*inputData[j*64+y*8+x];
     }
    }
   }
   outputData[i]=max(s,0.0)${channels === 8 ? "+inputData[i]" : ""};
 }`;
}
let pipeline,
  retryAt = 0,
  busy = false;
async function setup() {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw Error("GPU unavailable");
  const device = await adapter.requestDevice();
  device.lost.then(recover);
  const U = GPUBufferUsage;
  const create = (size, usage = U.STORAGE | U.COPY_DST) =>
    device.createBuffer({ size, usage });
  const input = create(768 * 4),
    read = create(2048, U.COPY_DST | U.MAP_READ);
  let last = input;
  const steps = [];
  for (let i = 0; i < 3; i++) {
    const module = device.createShaderModule({ code: shader(i ? 8 : 12) });
    const pipe = await device.createComputePipelineAsync({
      layout: "auto",
      compute: { module, entryPoint: "main" },
    });
    const a = new Float32Array([
      ...weights["layers." + i + ".bias"],
      ...weights["layers." + i + ".weight"],
    ]);
    const params = create(a.byteLength),
      out = create(2048, U.STORAGE | U.COPY_SRC);
    device.queue.writeBuffer(params, 0, a);
    const group = device.createBindGroup({
      layout: pipe.getBindGroupLayout(0),
      entries: [last, params, out].map((buffer, binding) => ({
        binding,
        resource: { buffer },
      })),
    });
    steps.push({ pipe, group });
    last = out;
  }
  let verified = false;
  return async (board) => {
    device.queue.writeBuffer(input, 0, planes(board));
    const encoder = device.createCommandEncoder();
    for (const { pipe, group } of steps) {
      const pass = encoder.beginComputePass();
      pass.setPipeline(pipe);
      pass.setBindGroup(0, group);
      pass.dispatchWorkgroups(8);
      pass.end();
    }
    encoder.copyBufferToBuffer(last, 0, read, 0, 2048);
    device.queue.submit([encoder.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const result = finish(new Float32Array(read.getMappedRange()));
    read.unmap();
    if (!verified) {
      const ref = spatial(board);
      if (!(
        Math.abs(ref.value - result.value) < 0.002 &&
        ref.logits.every((v, i) => Math.abs(v - result.logits[i]) < 0.002)
      ))
        throw Error("GPU validation failed");
      verified = true;
    }
    return result;
  };
}
function recover(){
  pipeline=undefined;
  retryAt=performance.now()+30000;
}
export async function gpuRoot(board, timeout = 80) {
  if (performance.now()<retryAt || busy || !globalThis.navigator?.gpu) return;
  busy = true;
  pipeline ??= setup();
  const work = pipeline
    .then((run) => run(board))
    .catch(() => {
      recover();
    })
    .finally(() => (busy = false));
  let timer;
  try {
    return await Promise.race([
      work,
      new Promise(resolve => { timer = setTimeout(resolve, timeout); }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
