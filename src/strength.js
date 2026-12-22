import { loadPolicy } from "./policy.js";
import { asset } from "./assets.js";

// The shipped Stockfish 19 builds advertise UCI_Elo 1320..3190.
export const ratings = [
  400,
  600,
  800,
  1000,
  1200,
  1320,
  1400,
  1600,
  1800,
  2000,
  2200,
  2400,
  2600,
  2800,
  3000,
  3190,
  "max",
];
export const ratingLabel = (value, jonathan = true) =>
  value === "tree"
    ? "MCTS"
    : value === "max"
      ? "Max"
      : value === "neural"
        ? "Neural only"
        : jonathan
          ? "≈ " + value
          : Number(value) < 1320
            ? value + " · simulated"
            : String(value);
export function options(select, value, jonathan = true, raw = false) {
  const list = raw ? ["neural", ...ratings] : ratings;
  select.replaceChildren(
    ...list.map((r) => new Option(ratingLabel(r, jonathan), String(r))),
  );
  select.value = String(value);
}
export async function model(rows) {
  const response = await fetch(asset("./policy.bin"));
  if (!response.ok) throw Error("Cannot load neural weights.");
  const policy = loadPolicy(await response.arrayBuffer());
  policy.reset(rows);
  return policy;
}
export function limits(value) {
  if (value === "max") return { nodes: 125000, elo: null };
  const r = Number(value);
  if (!ratings.includes(r)) throw Error("Invalid strength");
  return {
    nodes: Math.round(4500 + 45000 * Math.max(0, (r - 1320) / 1870) ** 2),
    elo: Math.max(1320, r),
  };
}
// A low target mixes legal slips into the weakest native preset. These
// probabilities are only difficulty settings, not measured player ratings.
export function slip(value, random) {
  return (
    Number(value) < 1320 &&
    random() < 0.55 * ((1320 - Number(value)) / 920) ** 1.3
  );
}
export async function rivalMove(game, engine, value, random = Math.random) {
  const request = limits(value);
  const reply = await engine.search(game, request);
  if (!slip(value, random)) return reply.move;
  const other = game
    .moves({ verbose: true })
    .filter((m) => m.lan !== reply.move);
  return other[Math.floor(random() * other.length)]?.lan || reply.move;
}
export async function jonathanMove(
  game,
  policy,
  preferred,
  value,
  engine,
  random = Math.random,
) {
  const legal = game.moves({ verbose: true });
  const mate = legal.find((m) => m.san.endsWith("#"));
  if (mate) return mate.lan;
  const logits = policy(game, legal);
  const top = legal[logits.indexOf(Math.max(...logits))].lan;
  const known = legal.some((m) => m.lan === preferred) ? preferred : top;
  if (value === "neural") return top;
  const request = limits(value),
    r = Number(value);
  if (r < 1320) {
    if (slip(value, random))
      return legal[Math.floor(random() * legal.length)].lan;
    if (known !== top && random() < r / 1320) return known;
    const temperature = 1.55 - (r - 400) / 800;
    const peak = Math.max(...logits);
    const weights = logits.map((x) => Math.exp((x - peak) / temperature));
    let threshold = random() * weights.reduce((a, b) => a + b, 0);
    return legal[weights.findIndex((w) => (threshold -= w) <= 0)]?.lan || top;
  }
  // Increase the frequency of engine assistance as the target rises. Even
  // at Max the learned move is searched first, without constraining replies.
  if (value !== "max" && random() > 0.32 + (0.68 * (r - 1320)) / 1870)
    return known;
  return (await engine.search(game, { ...request, preferred: known })).move;
}
