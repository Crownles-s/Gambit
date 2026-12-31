import gates from "../models/fusion76.json" with {type:"json"};

// The two gates were fitted on distinct NNUE outputs with identical labels.
// Scores are relative to the player to move. Keep forced outcomes outside fusion.
export function secondShare(local, second, neural, large) {
  const w = gates[large ? 77 : 76];
  const unit = x => Math.min(2,Math.abs(x)/400);
  const z = w[0]+w[1]*unit(local)+w[2]*unit(second-local)+
    w[3]*unit(local-neural)+w[4]*unit(second-neural);
  return 0.15+0.7/(1+Math.exp(-z));
}
