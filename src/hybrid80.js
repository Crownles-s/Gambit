// Jonathan 8.0. Sparse 16-plane stem, depthwise residual convolution,
// channel attention and joint move / win-draw-loss heads. Same orientation
// and padding as tools/train80.py, including Black's rank flip.
const C=128, planes=16;
const kernels=new WeakMap();
const squares=Array.from({length:64},(_,s)=>{
  const neighbours=[];
  for(let k=0;k<9;k++){
    const x=(s&7)+k%3-1, y=(s>>3)+Math.floor(k/3)-1;
    if(x>=0&&x<8&&y>=0&&y<8)neighbours.push([y*8+x,k]);
  }
  return neighbours;
});

export function valid80(model){
  const lengths={embedding:768*1024,bias:1024,head:1024,context:7,
    "stem.weight":C*planes*9,"stem.bias":C,"spatial.weight":C*9,"spatial.bias":C,
    "gate.weight":C*C,"gate.bias":C,"policy.weight":2*C,"policy.bias":2,
    "wdl.weight":3*(C+2),"wdl.bias":3};
  return model?.version===80 && model.width===1024 && model.channels===C &&
    model.samples?.train>=10000000 &&
    Object.entries(lengths).every(([key,size])=>Array.isArray(model[key]) &&
      model[key].length===size && model[key].every(Number.isFinite)) &&
    model.embedding.every(v=>Number.isInteger(v)&&Math.abs(v)<32768);
}

function transpose(a,rows,cols){
  const out=new Float32Array(a.length);
  for(let i=0;i<rows;i++)for(let j=0;j<cols;j++)out[j*rows+i]=a[i*cols+j];
  return out;
}
function prepare(net){
  return {
    stem:transpose(net["stem.weight"],C,planes*9),
    spatial:transpose(net["spatial.weight"],C,9),
    first:new Float32Array(64*C), second:new Float32Array(64*C),
    mean:new Float32Array(C),
    extras:new Uint8Array(256),
  };
}

export function spatial80(net,active,value){
  if(!kernels.has(net))kernels.set(net,prepare(net));
  const {stem,spatial,first,second,mean,extras}=kernels.get(net);
  mean.fill(0);
  extras.fill(0);
  for(let s=0;s<64;s++){
    first.set(net["stem.bias"],s*C);
    second.set(net["spatial.bias"],s*C);
  }
  function add(piece,s){
    // A source square contributes to the reversed offset of each output.
    for(const [dst,k] of squares[s]){
      const offset=(piece*9+8-k)*C;
      for(let c=0;c<C;c++)first[dst*C+c]+=stem[offset+c];
    }
  }
  for(const cell of active){
    if(cell>=768)continue;
    const p=cell>>6,s=cell&63;
    add(p,s);
    if(p===5||p===11){
      for(const [near] of squares[s])extras[(p===5?0:64)+near]=1;
    }else if(p===0||p===6){
      for(const [near,k] of squares[s]){
        if(p===0 && (k===6 || k===8))extras[128+near]=1;
        if(p===6 && (k===0 || k===2))extras[192+near]=1;
      }
    }
  }
  for(let i=0;i<256;i++)if(extras[i])add(12+(i>>6),i&63);
  for(let j=0;j<first.length;j++)first[j]=Math.max(0,first[j]);
  for(let s=0;s<64;s++){
    const i=s*C;
    for(const [src,k] of squares[s])
      for(let c=0;c<C;c++)second[i+c]+=first[src*C+c]*spatial[k*C+c];
    for(let c=0;c<C;c++){
      second[i+c]=Math.max(0,first[i+c]+second[i+c]);
      mean[c]+=second[i+c]/64;
    }
  }
  return heads80(net,second,mean,value);
}

export function heads80(net,second,mean,value){
  const gate=new Float32Array(C);
  for(let i=0;i<C;i++){
    let z=net["gate.bias"][i];
    for(let j=0;j<C;j++)z+=net["gate.weight"][i*C+j]*mean[j];
    gate[i]=1/(1+Math.exp(-z));
  }
  const maps=new Float32Array(128);
  for(let j=0;j<128;j++){
    const head=j>>6, s=j&63;
    let v=net["policy.bias"][head];
    for(let i=0;i<C;i++)v+=second[s*C+i]*gate[i]*net["policy.weight"][head*C+i];
    maps[j]=v;
  }
  const logits=net["wdl.bias"].map((v,i)=>{
    const offset=i*(C+2), w=net["wdl.weight"];
    for(let c=0;c<C;c++)v+=mean[c]*gate[c]*w[offset+c];
    return v+value*w[offset+C]+Math.abs(value)*w[offset+C+1];
  });
  const max=Math.max(...logits), p=logits.map(x=>Math.exp(x-max)), sum=p[0]+p[1]+p[2];
  return {maps,wdl:p.map(x=>x/sum)};
}

// Gate features are invariant under color reversal. Clip each correction
// before mixing, keeping static evaluation well below the mate range.
export function fusionFeatures(base,neural,second,pieces,check,rights){
  const unit=v=>Math.min(3,Math.abs(v)/400);
  return [1,pieces/32,Number(pieces<=12),Number(check),Number(rights),unit(base),
    unit(neural),unit(second),unit(second-neural),unit(neural-base),unit(second-base),
    Number(neural*second<0)];
}
export function fuse80(gate,base,neural,second,pieces,check,rights){
  const x=fusionFeatures(base,neural,second,pieces,check,rights);
  let a=0,b=0;
  for(let i=0;i<x.length;i++){
    a+=gate.weights[i]*x[i];
    b+=gate.weights[i+x.length]*x[i];
  }
  const m=Math.max(0,a,b), n=Math.exp(a-m), s=Math.exp(b-m);
  const clip=v=>Math.max(-320,Math.min(320,v-neural));
  return neural+(Math.exp(-m)*clip(base)+s*clip(second))/(Math.exp(-m)+n+s);
}
