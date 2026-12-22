// Progress belongs to the active local player. The engine and Forge are shared.
const key = "gambit-court-v1";
const fresh = (name) => ({
  name,
  archive: [],
  puzzles: [],
  solved: 0,
  theme: "oak",
  wins: 0,
  played: 0,
});
let state = { active: 0, players: [fresh("Player")] };
try {
  const saved = JSON.parse(localStorage.getItem(key));
  if (saved?.players?.[saved.active]) state = saved;
} catch {}
export const player = () => state.players[state.active];
export function persist() {
  try {
    localStorage.setItem(key, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
export const profiles = () => state.players;
export function switchPlayer(index) {
  if (!state.players[index]) return;
  state.active = index;
  persist();
}
export function createPlayer(name) {
  name = name.trim().slice(0, 24);
  if (
    !name ||
    state.players.some((p) => p.name.toLowerCase() === name.toLowerCase())
  )
    return false;
  state.players.push(fresh(name));
  switchPlayer(state.players.length - 1);
  return true;
}
