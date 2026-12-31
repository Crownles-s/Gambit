"""Train bounded independent gates for the original and million-position networks."""
import json
from pathlib import Path
import numpy as np
from cuda77 import init, kernel, upload, read

module = init("""
extern "C" __global__ void gate(const float* data,const float* w,float* grad,float* err,int n) {
    int i=blockIdx.x*blockDim.x+threadIdx.x;
    if(i>=n) return;
    float a=data[4*i], b=data[4*i+1], c=data[4*i+2], target=data[4*i+3];
    float f[5]={1.f,fminf(2.f,fabsf(a)/400),fminf(2.f,fabsf(b-a)/400),
                fminf(2.f,fabsf(a-c)/400),fminf(2.f,fabsf(b-c)/400)};
    float z=0;
    for(int j=0;j<5;j++) z+=w[j]*f[j];
    float s=1/(1+expf(-z));
    float shift=(.15f+.7f*s)*(b-a);
    float v=tanhf((a+fminf(210.f,fmaxf(-210.f,shift)))/400);
    float d=v-tanhf(target/400);
    err[i]=d*d;
    if(fabsf(shift)<210)
        for(int j=0;j<5;j++) atomicAdd(grad+j,d*(1-v*v)*.7f*s*(1-s)*(b-a)/400*f[j]);
}
extern "C" __global__ void step(float* w,float* grad,int n) {
    int j=threadIdx.x;
    w[j]=fmaxf(-5.f,fminf(5.f,w[j]-500.f*grad[j]/n));
    grad[j]=0;
}
""")
gate,step=kernel(module,"gate"),kernel(module,"step")
rows=np.fromfile("data/j795/gates.f32",np.float32).reshape(-1,1,4)
models={}
for j in range(1):
    x=np.ascontiguousarray(rows[:,j,:])
    split=len(x)-3000
    data=upload(x)
    err=upload(np.zeros(len(x),np.float32))
    g=upload(np.zeros(5,np.float32))
    w=upload(np.array([.7137665,0,0,0,0],np.float32))
    best=float("inf")
    for epoch in range(121):
        if epoch%10==0:
            gate((len(x)+255)//256,256,data,w,g,err,len(x))
            upload(np.zeros(5,np.float32),g)
            mse=read(err,len(x))[split:].mean()
            if epoch==0:
                print("Fixed gate",mse)
            if mse<best:
                best=mse
                models[str(76+j)]=read(w,5).tolist()
        gate((split+255)//256,256,data,w,g,err,split)
        step(1,5,w,g,split)
    print("Selected gate",best,models[str(76+j)])
Path("models/fusion76.json").write_text(json.dumps(models)+"\n")
