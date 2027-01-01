"""Train Jonathan's 1024-wide NNUE and 128-channel CNN together on CUDA.
Run fetch80.js, positions80.js, then this file with CUDA PyTorch and NumPy.
The final evaluation and fusion partitions receive no gradients here.
"""
import argparse
import hashlib
import json
import time
from pathlib import Path
import numpy as np
import torch
from torch import nn
from torch.nn import functional as F

root = Path("data/j80")
W, C, PLANES = 1024, 128, 16
torch.manual_seed(8001)
torch.set_num_threads(4)


class Hybrid(nn.Module):
    def __init__(self):
        super().__init__()
        self.embedding = nn.Linear(768, W)
        self.head = nn.Linear(W, 1, bias=False)
        self.context = nn.Linear(5, 1, bias=False)
        self.stem = nn.Conv2d(PLANES, C, 3, padding=1)
        self.spatial = nn.Conv2d(C, C, 3, padding=1, groups=C)
        self.gate = nn.Linear(C, C)
        self.policy = nn.Conv2d(C, 2, 1)
        self.wdl = nn.Linear(C+2, 3)
        # Moving and opposing king neighbourhoods, then their pawn attacks.
        planes = torch.zeros(4,64,64)
        for s in range(64):
            for t in range(64):
                dx,dy = abs(s%8-t%8), t//8-s//8
                if max(dx,abs(dy))<=1:
                    planes[:2,s,t]=1
                if dx==1 and abs(dy)==1:
                    planes[2 if dy==1 else 3,s,t]=1
        self.register_buffer("planes",planes,persistent=False)

    @torch.no_grad()
    def warm_start(self):
        # Start the NNUE from scratch. The old value network saw the beginning
        # of this archive, including some positions now reserved for testing.
        self.context.weight[0].copy_(torch.tensor([.25,0.,0.,0.,0.]))
        old = json.loads(Path("models/policy73.json").read_text())
        for key, param in self.named_parameters():
            source=key.replace("policy.","head.")
            if key.startswith(("head.","embedding.","context.","wdl.")):
                continue
            shape=list(param.shape)
            shape=[96 if d==128 else 12 if d==16 else d for d in shape]
            param[tuple(slice(d) for d in shape)].copy_(torch.tensor(old[source]).view(shape))
        self.stem.weight[:96,12:].zero_()
        self.gate.weight[:96,96:].zero_()
        self.policy.weight[:,96:].zero_()

    def forward(self,x,context):
        hidden = self.embedding(x).clamp(0,1).square()
        value = (self.head(hidden).float()+self.context(context).float()).squeeze(1)
        board=x.view(-1,12,64)
        extras=torch.bmm(board[:,[5,11,0,6]].transpose(0,1),self.planes).transpose(0,1).clamp_max(1)
        maps=torch.cat((board,extras),1).view(-1,PLANES,8,8).contiguous(memory_format=torch.channels_last)
        stem=self.stem(maps).relu()
        spatial=(stem+self.spatial(stem)).relu()
        mean=spatial.mean((2,3))
        gate=self.gate(mean).sigmoid()
        logits=self.policy(spatial*gate[:,:,None,None]).flatten(2)
        outcomes=self.wdl(torch.cat((mean*gate,value[:,None],value.abs()[:,None]),1))
        return value, logits.float(), outcomes.float()


def inputs(rows):
    n=len(rows)
    x=torch.zeros(n,769,device=rows.device)
    cells=rows[:,8:].long()
    indices=torch.where(torch.arange(32,device=rows.device)[None,:]<rows[:,0:1],cells,768)
    x.scatter_(1,indices,1)
    rights=(rows[:,3:4].int()>>torch.arange(4,device=rows.device))&1
    return x[:,:768],torch.cat((rows[:,1:2].float()/100,rights),1)


def metrics(model,rows,amp):
    x,context=inputs(rows)
    with torch.autocast("cuda",dtype=torch.bfloat16,enabled=amp):
        value,policy,outcomes=model(x,context)
    score=(rows[:,2].float()/400).tanh()
    # Distilled soft W/D/L supervision from evaluation, not game results.
    draw=(1-score.abs())*.60
    target=torch.stack(((1-draw+score)/2,draw,(1-draw-score)/2),1)
    mse=F.mse_loss(value.tanh(),score)
    ce=F.cross_entropy(policy.flatten(0,1),rows[:,4:6].long().flatten())
    wdl=F.cross_entropy(outcomes,target)
    return torch.stack((mse,ce,wdl))


def run(args):
    assert torch.cuda.is_available() and torch.cuda.is_bf16_supported()
    print(torch.__version__,torch.cuda.get_device_name(0),flush=True)
    path=root/"records.i16"
    if args.smoke and not path.exists():
        path=root/"records.tmp"
    if not args.smoke:
        info=json.loads((root/"manifest.json").read_text())
        with path.open("rb") as f:
            assert hashlib.file_digest(f,"sha256").hexdigest()==info["sha256"]
    raw=np.fromfile(path,dtype=np.int16,count=202000*40 if args.smoke else -1).reshape(-1,40)
    if not args.smoke:
        assert np.bincount(raw[:,6]).tolist()==info["counts"]==[10000000,50000,20000,30000]
    device="cuda"
    data=torch.from_numpy(raw).to(device)
    training=(data[:,6]==0).nonzero().flatten()
    valid=data[data[:,6]==2]
    model=Hybrid()
    model.warm_start()
    model.to(device,memory_format=torch.channels_last)
    opt=torch.optim.AdamW(model.parameters(),lr=.0015,fused=True)
    weights=torch.tensor([6.,1.,.45],device=device)
    @torch.no_grad()
    def measure(batch):
        return sum(metrics(model,r,False)*len(r) for r in batch.split(args.batch))/len(batch)
    baseline=measure(valid)
    print("Before [MSE, policy CE, WDL CE]",baseline.tolist(),flush=True)
    best=float("inf")
    begin=0
    if args.resume:
        state=torch.load(root/"last.pt",weights_only=True)
        assert state["sha256"]==info["sha256"]
        model.load_state_dict(state["model"])
        opt.load_state_dict(state["opt"])
        best,begin=state["best"],state["epoch"]
        torch.cuda.set_rng_state(state["rng"])
    for epoch in range(begin,1 if args.smoke else args.epochs):
        tick=time.monotonic()
        order=training[torch.randperm(len(training),device=device)]
        steps=(len(order)+args.batch-1)//args.batch
        for step,indices in enumerate(order.split(args.batch)):
            progress=(epoch+step/steps)/args.epochs
            opt.param_groups[0]["lr"]=.00012+.00138*(1-progress)**1.5
            opt.zero_grad(set_to_none=True)
            loss=metrics(model,data[indices],True)@weights
            loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(),2.0)
            opt.step()
            if step%500==499:
                print(epoch+1,step+1,steps,"loss",round(loss.item(),5),"seconds",round(time.monotonic()-tick,1),flush=True)
        scores=measure(valid)
        print("Epoch",epoch+1,scores.tolist(),"seconds",round(time.monotonic()-tick,1),
              "peak MB",torch.cuda.max_memory_allocated()//1000000,flush=True)
        if args.smoke:
            return
        assert torch.isfinite(scores).all()
        if (scores@weights).item()<best:
            best=(scores@weights).item()
            torch.save(dict(epoch=epoch+1,model=model.state_dict(),sha256=info["sha256"]),root/"best.pt")
        torch.save(dict(epoch=epoch+1,model=model.state_dict(),opt=opt.state_dict(),best=best,
                        rng=torch.cuda.get_rng_state(),sha256=info["sha256"]),root/"temp.pt")
        (root/"temp.pt").replace(root/"last.pt")
    state=torch.load(root/"best.pt",weights_only=True)
    assert state["sha256"]==info["sha256"]
    model.load_state_dict(state["model"])
    with torch.no_grad():
        w=model.embedding.weight
        w.copy_((w*4096).round()/4096)
        assert w.abs().max()<7.99
        test=data[data[:,6]==3]
        test_scores=measure(test)
        print("Quantized test",test_scores.tolist(),"best epoch",state["epoch"],flush=True)
        assert test_scores.isfinite().all()
        assert test_scores[0]<F.mse_loss((test[:,1].float()/400).tanh(),(test[:,2].float()/400).tanh())
        payload=dict(version=80,width=W,channels=C,source="https://database.lichess.org/lichess_db_eval.jsonl.zst",
                     license="CC0-1.0",dataset=info["sha256"],samples=dict(zip(["train","fusion","validation","test"],info["counts"])),
                     epoch=state["epoch"],test=test_scores.tolist(),wdlTarget="evaluation-derived",
                     embedding=(w.T.flatten()*4096).int().tolist(),bias=model.embedding.bias.tolist(),
                     head=model.head.weight.flatten().tolist(),context=model.context.weight.flatten().tolist()+[0,0])
        for key,param in model.named_parameters():
            if key.startswith(("stem.","spatial.","gate.","policy.","wdl.")):
                payload[key]=param.flatten().tolist()
        x,c=inputs(test[:1].cpu())
        value,logits,wdl=model.cpu()(x,c)
        payload["fixture"]=[x[0].nonzero().flatten().tolist(),c[0].tolist(),value.item(),logits.flatten().tolist(),wdl.softmax(1).flatten().tolist()]
        Path("models/hybrid80.json").write_text(json.dumps(payload,separators=(",",":"),allow_nan=False)+"\n")


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--smoke",action="store_true")
    parser.add_argument("--resume",action="store_true")
    parser.add_argument("--epochs",type=int,default=3)
    parser.add_argument("--batch",type=int,default=2048)
    run(parser.parse_args())
