"""A shared scorer for legal chess moves, with side-to-move orientation."""
from pathlib import Path
import argparse
import json
import time
import torch
from torch import nn
from torch.nn import functional as F
import numpy as np

NAME = "jonathan-spatial-v2"


class SpatialNet(nn.Module):
    def __init__(self):
        super().__init__()
        self.features = nn.Sequential(
            nn.Conv2d(18, 16, 3, padding=1), nn.LeakyReLU(0.1),
            nn.Conv2d(16, 16, 3, padding=1), nn.LeakyReLU(0.1),
            nn.Conv2d(16, 16, 3, padding=1), nn.LeakyReLU(0.1))
        self.head = nn.Sequential(nn.Linear(82, 32), nn.LeakyReLU(0.1), nn.Linear(32, 1))
        ids = torch.arange(20481).sub(1).clamp_min(0)
        a, b = ids//320, ids//5 % 64
        distance = torch.stack([(a%8-b%8).abs()/7, (b//8-a//8)/7, b//8/7,
                                (7-(b%8-3.5).abs()-(b//8-3.5).abs())/7], 1)
        self.register_buffer("squares", torch.stack([a ^ 56, b ^ 56], 1), persistent=False)
        self.register_buffer("geometry", torch.cat([F.one_hot(ids%5, 5)[:,1:], distance], 1), persistent=False)
        self.register_buffer("bits", (torch.arange(8)[:,None] >> torch.arange(3) & 1).float(), persistent=False)

    def forward(self, boards, moves):
        # Move ID zero is padding. Gather only real candidate squares.
        batch, k = moves.shape[:2]
        locations = torch.cat([boards,self.features(boards)],1).flatten(2).transpose(1,2).reshape(-1,34)
        valid = moves[:,:,0].nonzero()
        i, j = valid.unbind(1)
        move, src, dst = moves[i,j].long().unbind(1)
        sq = self.squares[move] + i[:,None]*64
        features = torch.cat([locations[sq].flatten(1), self.bits[src],self.bits[dst],self.geometry[move]],1)
        scores = boards.new_full((batch,k),-torch.inf)
        scores[i,j] = self.head(features).flatten()
        return scores


def data(path):
    with np.load(path) as shard:
        x = np.unpackbits(shard['boards'],axis=1).reshape(-1,8,8,18)
        return torch.from_numpy(x).permute(0,3,1,2), torch.from_numpy(shard['moves'].astype(np.int16)), torch.from_numpy(shard['target'])


def batches(dataset, shuffle=False, size=512):
    x,m,y=dataset
    order = torch.randperm(len(y)) if shuffle else torch.arange(len(y))
    for idx in order.split(size):
        yield x[idx].float().contiguous(memory_format=torch.channels_last),m[idx],y[idx]


def training_batches(folder):
    index = folder / 'shards.txt'
    if not index.exists():
        yield from batches(data(folder / 'train.npz'), True)
        return
    count = int(index.read_text())
    for i in torch.randperm(count).tolist():
        yield from batches(data(folder / f'train-{i:06}.npz'), True)


@torch.no_grad()
def evaluate(model, dataset, legacy=False):
    model.eval()
    total, hits, five, loss = 0,0,0,0.
    for x,m,y in batches(dataset):
        if legacy:
            # The original model scores absolute squares. Average its metrics
            # across two predictions on each position and its color-reflected twin.
            ids=m[:,:,0].long()-1
            mirror=x[:,[6,7,8,9,10,11,0,1,2,3,4,5,12,15,16,13,14,17]].flip(2)
            mirror[:,12]=0
            flipped=(((ids//320 ^ 56)*64+(ids//5%64 ^ 56))*5+ids%5)
            def score(boards,labels):
                h=model.head[:2](model.features(boards))
                w=model.head[2]
                ind=labels.clamp(0,20479)
                return ((w.weight[ind]*h[:,None]).sum(2)+w.bias[ind]).masked_fill(ids<0,-torch.inf)
            predictions=[score(x,ids),score(mirror,flipped)]
        else:
            predictions=[model(x,m)]
        for logits in predictions:
            hits+=int((logits.argmax(1)==y).sum())
            five+=int((logits.topk(5,1).indices==y[:,None]).sum())
            total+=len(y)
            loss+=F.cross_entropy(logits,y,reduction='sum').item()
    return dict(top1=hits/total, top5=five/total, loss=loss/total)


def train(dataset,base,output,epochs,threads):
    from .model import ENCODING, load_policy
    torch.set_num_threads(threads)
    torch.manual_seed(42)
    output.mkdir(parents=True,exist_ok=False)
    teacher=load_policy(base)
    model=SpatialNet().to(memory_format=torch.channels_last)
    if hasattr(teacher, "geometry"):
        model.load_state_dict(teacher.state_dict())
    else:
        model.features[:4].load_state_dict(teacher.features[:4].state_dict())
    validation=data(dataset/'validation.npz')
    opt=torch.optim.AdamW(model.parameters(),lr=.003)
    schedule=torch.optim.lr_scheduler.CosineAnnealingLR(opt,epochs,eta_min=.0004)
    report={'epochs':[],'selected':0,'threads':threads,'seed':42}
    best=float("inf")
    for epoch in range(1,epochs+1):
        start=time.monotonic()
        model.train()
        for i,(x,m,y) in enumerate(training_batches(dataset)):
            loss=F.cross_entropy(model(x,m),y)
            opt.zero_grad(set_to_none=True)
            loss.backward()
            opt.step()
            if i%100==0: print(epoch,i,round(loss.item(),4),round(time.monotonic()-start,1),flush=True)
        schedule.step()
        metrics=evaluate(model,validation)
        print("validation",epoch,metrics,flush=True)
        report['epochs'].append(metrics)
        if metrics['loss']<best:
            best=metrics['loss']
            report['selected']=epoch
            torch.save(dict(model=NAME, state_dict=model.state_dict(), **ENCODING),output/'candidate.pt')
        (output/'progress.json').write_text(json.dumps(report,indent=2)+'\n')
    model.load_state_dict(torch.load(output/'candidate.pt',map_location='cpu',weights_only=True)['state_dict'])
    test=data(dataset/'test.npz')
    report.update(previous=evaluate(teacher,test,not hasattr(teacher, "geometry")),candidate=evaluate(model,test))
    print(report,flush=True)
    (output/'metrics.json').write_text(json.dumps(report,indent=2)+'\n')


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--dataset',type=Path,default=Path('runs/corpus'))
    p.add_argument('--base',type=Path,default=Path('models/historical.pt'))
    p.add_argument('--output',type=Path,default=Path('runs/spatial'))
    p.add_argument('--epochs',type=int,default=6)
    p.add_argument('--threads',type=int,default=3)
    train(**vars(p.parse_args()))
