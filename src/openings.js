export const key = (fen) => fen.split(" ").slice(0, 4).join(" ");

export function indexBook(rows) {
  const book = new Map();
  for (const [position, eco, name, pgn] of rows) {
    const entry = { eco, name, pgn };
    if (!book.has(position)) book.set(position, []);
    book.get(position).push(entry);
  }
  return book;
}

export function identify(
  game,
  book,
  history = game.history({ verbose: true }),
) {
  for (let i = history.length - 1; i >= 0; i--) {
    const matches = book.get(key(history[i].after));
    if (matches) return { matches, ply: i + 1 };
  }
  return null;
}

import { Chess } from "chess.js";

// Keep moves on the stack for PGN export, castling rights and draw history.
export function openingGame(pgn) {
  const game = new Chess();
  for (const token of pgn.split(/\s+/)) {
    if (!token.endsWith(".")) game.move(token, { strict: true });
  }
  const mate = game.isCheckmate() ? game.undo() : null;
  return { game, side: game.turn(), startPly: game.history().length, mate };
}
