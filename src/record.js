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
const recoveryKey = key + "-backup";
function readProfile(id) {
  try {
    const data = JSON.parse(localStorage.getItem(id));
    if (
      Number.isSafeInteger(data?.active) &&
      Array.isArray(data.players) &&
      data.players[data.active] &&
      data.players.every(
        (p) =>
          typeof p?.name === "string" &&
          Array.isArray(p.archive) &&
          Array.isArray(p.puzzles),
      )
    )
      return data;
  } catch {}
}
const primary = readProfile(key);
if (primary) state = primary;
else {
  const backup = readProfile(recoveryKey);
  if (backup) {
    state = backup;
    try {
      localStorage.setItem(key, JSON.stringify(backup));
    } catch {}
  }
}
export const player = () => state.players[state.active];
export function persist() {
  try {
    const bytes = JSON.stringify(state);
    try {
      localStorage.setItem(key, bytes);
    } catch {
      // The primary takes priority when the profile outgrows its mirror.
      if (!localStorage.getItem(recoveryKey)) return false;
      const mirror=localStorage.getItem(recoveryKey);
      localStorage.removeItem(recoveryKey);
      try{localStorage.setItem(key,bytes)}
      catch{
        localStorage.setItem(recoveryKey,mirror);
        return false;
      }
    }
    try {
      localStorage.setItem(recoveryKey, bytes);
    } catch {}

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
export const scope = (key) => (state.active ? key + "-" + state.active : key);
export function archiveGame(
  game,
  { mode, side, result, opening = "", versusBot = false },
) {
  const p = player();
  const outcome =
    result === "1/2-1/2"
      ? "Draw"
      : (side === "w") === (result === "1-0")
        ? "Win"
        : "Loss";
  const name = p.name.replace(/[^a-zA-Z0-9 ._-]/g, "").trim() || "Player";
  game.setHeader("Result", result);
  game.setHeader(
    "White",
    side === "w" ? name : versusBot ? "Jonathan" : "Guest",
  );
  game.setHeader(
    "Black",
    side === "b" ? name : versusBot ? "Jonathan" : "Guest",
  );
  game.setHeader("Event", "Gambit " + mode);
  const item = {
    pgn: game.pgn(),
    mode,
    result,
    side,
    outcome,
    opening,
    time: Date.now(),
    plies: game.history().length,
    versusBot,
  };
  p.archive.unshift(item);
  p.archive.length = Math.min(100, p.archive.length);
  if (versusBot) {
    p.played++;
    if (outcome === "Win") {
      p.wins++;
      if (["gentle", "classic", "deep"][p.stage || 0] === mode)
        p.stage = (p.stage || 0) + 1;
    }
  }
  persist();
  return item.time;
}
