// Recreate the extended local validation bank from the held-out J80 test split.
import {
  readFileSync,
  openSync,
  readSync,
  closeSync,
  writeFileSync,
} from "node:fs";
import { Chess } from "chess.js";
import { heldOut } from "../src/autopilot.js";

const file = openSync("data/j80/records.i16", "r");
const row = new Int16Array(40),
  checks = [];
for (const [position, cp, index] of JSON.parse(
  readFileSync("data/j80/sample.json"),
)) {
  if (index % 1010 < 1007 || !heldOut(position)) continue;
  if (
    readSync(file, row, 0, 80, index * 80) !== 80 ||
    row[6] !== 3 ||
    row[2] !== cp
  )
    throw Error("Split mismatch");
  const fen = position + " 0 1",
    flip = position.split(" ")[1] === "w" ? 0 : 56;
  const square = (n) => "abcdefgh"[(n ^ flip) % 8] + (1 + ((n ^ flip) >> 3));
  const lan = square(row[4]) + square(row[5]);
  try {
    new Chess(fen).move(lan);
  } catch {
    continue;
  }
  checks.push([fen, lan, cp]);
  if (checks.length === 1536) break;
}
closeSync(file);
if (checks.length !== 1536) throw Error("Incomplete validation bank");
writeFileSync("models/check67.json", JSON.stringify(checks) + "\n");
