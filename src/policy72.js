import general from "../models/policy72.json" with { type:"json" };
import tactical from "../models/policy73.json" with { type:"json" };
import { patches } from "./neural60.js";
import { evaluations } from "./evaluationCache.js";

export const networks = {72:general, 73:tactical};
const C = 96;
const neighbors = Array.from({length:64}, (_,s) => {
  const cells = [];
  for (let k=0; k<9; k++) {
    const x = (s&7) + k%3 - 1, y = (s>>3) + Math.floor(k/3) - 1;
    if (x>=0 && x<8 && y>=0 && y<8) cells.push([(8*y+x)*C,k]);
  }
  return cells;
});
const first = new Float32Array(64*C), second = new Float32Array(64*C);
const mean = new Float32Array(C), gate = new Float32Array(C);

// Portable scalar implementation of the ONNX graph. Skip empty input planes.
export function policyMaps(net, active) {
  const stem = net["stem.weight"], spatial = net["spatial.weight"];
  for (let s=0; s<64; s++) first.set(net["stem.bias"], s*C);
  const indices = patches(active);
  for (let k=0; k<indices.length; k+=2) {
    const dst = indices[k]*3, src = indices[k+1]/32;
    for (let c=0; c<C; c++) first[dst+c] += stem[c*108+src];
  }
  for (let j=0; j<first.length; j++) first[j] = Math.max(0, first[j]);
  mean.fill(0);
  for (let s=0; s<64; s++) {
    const i = s*C;
    second.set(net["spatial.bias"], i);
    for (const [src,k] of neighbors[s])
      for (let c=0; c<C; c++) second[i+c] += first[src+c]*spatial[9*c+k];
    for (let c=0; c<C; c++) {
      second[i+c] = Math.max(0, first[i+c]+second[i+c]);
      mean[c] += second[i+c]/64;
    }
  }
  for (let c=0; c<C; c++) {
    let v = net["gate.bias"][c];
    for (let j=0; j<C; j++) v += net["gate.weight"][c*C+j]*mean[j];
    gate[c] = 1/(1+Math.exp(-v));
  }
  const result = new Float32Array(128);
  for (let s=0; s<128; s++) {
    const offset = (s>>6)*C, square = (s&63)*C;
    let v = net["head.bias"][s>>6];
    for (let c=0; c<C; c++) v += net["head.weight"][offset+c]*gate[c]*second[square+c];
    result[s] = v;
  }
  return result;
}

export function mapsFor(key, version, compute) {
  return evaluations.read(key, "policy"+version, compute);
}

export function blendPolicy(key, active, encoded, moves, cnn, tactics) {
  const maps = mapsFor(key,72,() => policyMaps(general,active));
  let sharp, center;
  return encoded.map(([a,b],i) => {
    let score = maps[a]+maps[b+64];
    if (tactics && (moves[i].captured || moves[i].promotion || moves[i].san.includes("+"))) {
      if (!sharp) {
        sharp = mapsFor(key,73,() => policyMaps(tactical,active));
        center = encoded.reduce((n,[x,y]) => n + sharp[x]+sharp[y+64],0)/encoded.length;
      }
      // Use relative board logits. Both heads have arbitrary constant offsets.
      const adjustment = sharp[a]+sharp[b+64]-center;
      score += Math.tanh(adjustment/5);
    }
    return 0.75*cnn[i] + 0.25*score;
  });
}
