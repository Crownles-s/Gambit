"""Learn the static search gate on a split never used to fit the network."""
from pathlib import Path
import json
import numpy as np
import torch

torch.manual_seed(801)
root=Path("data/j80")
meta=json.loads((root/"manifest.json").read_text())
data=torch.tensor(np.fromfile(root/"gates.f32",np.float32).reshape(-1,17),device="cuda")
train,test=data[data[:,0]==1],data[data[:,0]==3]
assert len(train)==50000 and len(test)==30000
gate=torch.nn.Linear(12,2,bias=False,device="cuda")
torch.nn.init.zeros_(gate.weight)
optimizer=torch.optim.Adam(gate.parameters(),lr=.05)

def loss(rows):
    logits=gate(rows[:,5:])
    weights=torch.cat((torch.zeros_like(logits[:,:1]),logits),1).softmax(1)
    correction=(rows[:,2:5]-rows[:,3:4]).clamp(-320,320)
    combined=rows[:,3]+(correction*weights).sum(1)
    mse=lambda x:((x/400).tanh()-(rows[:,1]/400).tanh()).square().mean()
    return mse(combined),mse(rows[:,2]),mse(rows[:,3]),mse(rows[:,4])

for step in range(400):
    optimizer.zero_grad(set_to_none=True)
    objective=loss(train)[0]+gate.weight.square().mean()*.00002
    objective.backward()
    optimizer.step()

with torch.no_grad():
    metrics=[x.item() for x in loss(test)]
    print("Test MSE [fusion, classical, NNUE, auxiliary]",metrics)
    assert metrics[0]<min(metrics[1:]) and torch.isfinite(gate.weight).all()
    result=dict(version=80,dataset=meta["sha256"],train=len(train),test=len(test),
                weights=gate.weight.flatten().tolist(),mse=metrics)
    Path("models/fusion80.json").write_text(json.dumps(result,separators=(",",":"),allow_nan=False)+"\n")
