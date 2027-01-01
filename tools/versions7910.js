import base from "../models/mcts-v5.0.json" with {type:"json"};
import { readFileSync } from "node:fs";
import { Chess } from "chess.js";
import { openingPreferences } from "../src/repertoire7910.js";

export const incumbent={...base,search53:true,search56:true,search57:true,search592:true,
  hybrid60:true,hybrid65:true,dual70:true,reuse71:true,cnn72:true,tactics73:true,
  learn74:true,search75:true,fusion76:true,large77:true,phase78:true,parallel79:true,search795:true};
export const previous={...incumbent,search799:true};
export const latest={...previous,search7910:true};
export const hybrid80={...latest,hybrid80:true};

export const search85={...hybrid80,search85:true};
let catalogue;
export function preferences(b) {
  if(b._history.length>=20 || !b._history.length && b.moveNumber()>1)return;
  catalogue??=JSON.parse(readFileSync("public/openings.json")).map(row=>({pgn:row[3]}));
  return openingPreferences(catalogue,[],b.history(),new Chess(b.fen()).moves({verbose:true}),b.turn());
}
