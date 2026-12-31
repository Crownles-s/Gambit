"""GPU-only NNUE trainer. Run positions77.js first, then use uv with numpy
and nvidia-cuda-nvrtc-cu12==12.9.86. The final 20,000 rows never get gradients."""
import json
import hashlib
from pathlib import Path

import numpy as np
from cuda77 import init, kernel, upload, read

cuda = init("""
constexpr int W=512, bias=768*W, head=bias+W, context=head+W;
extern "C" __global__ void train(const short *rows, const int *order,
    const float *w, float *grad, float *loss, int begin, int update) {
    int j=threadIdx.x;
    auto r=rows+36*order[begin+blockIdx.x];
    float v=w[bias+j];
    for(int p=0;p<r[0];p++) v+=w[r[p+4]*W+j];
    float a=fminf(fmaxf(v,0.f),1.f);
    __shared__ float sums[W];
    sums[j]=w[head+j]*a*a;
    __syncthreads();
    for(int s=W/2;s>0;s>>=1) {
        if(j<s) sums[j]+=sums[j+s];
        __syncthreads();
    }
    float z=sums[0]+w[context]*r[1]*.01f;
    for(int i=0;i<4;i++) if(r[3]&(1<<i)) z+=w[context+1+i];
    float value=tanhf(z), diff=value-tanhf(r[2]*.0025f);
    if(!j) loss[blockIdx.x]=diff*diff;
    if(!update) return;
    float delta=diff*(1-value*value);
    if(!j) {
        atomicAdd(grad+context,delta*r[1]*.01f);
        for(int i=0;i<4;i++) if(r[3]&(1<<i)) atomicAdd(grad+context+1+i,delta);
    }
    if(a>0) atomicAdd(grad+head+j,delta*a*a);
    if(a>0 && a<1) {
        float g=delta*w[head+j]*2*a;
        atomicAdd(grad+bias+j,g);
        for(int p=0;p<r[0];p++) atomicAdd(grad+r[p+4]*W+j,g);
    }
}
extern "C" __global__ void adam(float *w,float *g,float *m,float *v,
    int n,float rate,float scale) {
    int i=blockIdx.x*blockDim.x+threadIdx.x;
    if(i>=n) return;
    float d=g[i]*scale;
    g[i]=0;
    m[i]=.9f*m[i]+.1f*d;
    v[i]=.999f*v[i]+.001f*d*d;
    w[i]-=rate*m[i]/(sqrtf(v[i])+1.e-8f);
}
""")
train = kernel(cuda, "train")
adam = kernel(cuda, "adam")
data = np.fromfile("data/j795/positions.i16", np.int16).reshape(1020000,36)
assert data[:,0].min() >= 4 and data[:,0].max() <= 32
assert data[:,4:].max() < 768 and data[:,4:].min() >= 0
rows = upload(data)
indices = np.arange(len(data),dtype=np.int32)
order = upload(indices)
loss = upload(np.zeros(10000,np.float32))
rng = np.random.default_rng(7700)
width = 512
size = 770*width+5
initial = rng.uniform(-.033,.033,size).astype(np.float32)
initial[-5:] = [.25,0,0,0,0]
w = upload(initial)
g,m,v = [upload(np.zeros_like(initial)) for _ in range(3)]
batch, step, best = 2048, 0, np.inf
for epoch, lr in enumerate([.002,.0015,.001,.0007,.0005,.0003,.0002,.0001]):
    rng.shuffle(indices[:1000000])
    upload(indices,order)
    for start in range(0,1000000,batch):
        count=min(batch,1000000-start)
        train(count,width,rows,order,w,g,loss,start,1)
        step+=1
        rate=lr*(1-.999**step)**.5/(1-.9**step)
        adam((size+255)//256,256,w,g,m,v,size,rate,1/count)
    train(10000,width,rows,order,w,g,loss,1000000,0)
    metric=read(loss,10000).mean()
    print(epoch+1,"validation MSE",metric,flush=True)
    if metric < best:
        best=metric
        checkpoint=read(w,size)
        chosen=epoch+1

weights=checkpoint[:768*width]
weights[:]=np.round(weights*4096)/4096
assert np.max(np.abs(weights))<7.99
upload(checkpoint,w)
train(10000,width,rows,order,w,g,loss,1010000,0)
test=float(read(loss,10000).mean())
baseline=np.mean((np.tanh(data[-10000:,1]/400)-np.tanh(data[-10000:,2]/400))**2)
print("quantized test MSE",test,"material",baseline,"epoch",chosen)
assert test < baseline
net=dict(version=77, embedding=(weights*4096).astype(int).tolist(),
         bias=checkpoint[768*width:769*width].tolist(),head=checkpoint[769*width:-5].tolist(),
         context=checkpoint[-5:].tolist()+[0,0],samples=dict(train=1000000,validation=10000,test=10000),
         source="https://database.lichess.org/lichess_db_eval.jsonl.zst",license="CC0-1.0",
         dataset=hashlib.sha256(data.tobytes()).hexdigest(),epoch=chosen)
Path("models/value77.json").write_text(json.dumps(net,separators=(",",":"))+"\n")
