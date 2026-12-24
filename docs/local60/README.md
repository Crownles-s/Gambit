# Local development checks for Gambit 6.0

These results describe the local build on 31 December 2026. Package metadata remains at 5.6.0 while release checks continue.

## Paired benchmark

Jonathan played both colors from each of 250 openings against Stockfish 19 Lite set to 1400. Jonathan used eight simulations per move and Stockfish used 500 nodes. Both arms used the same bundled policy. Learning was disabled and these games were kept out of training.

| Engine | Wins | Draws | Losses | Points | Score |
| --- | ---: | ---: | ---: | ---: | ---: |
| [3.1 games](champion.pgn) | 119 | 82 | 299 | 160/500 | 32.0% |
| [4.5 games](student.pgn) | 272 | 71 | 157 | 307.5/500 | 61.5% |

The [results](results.json) include model digests. The 4.5 option scored better in this specific match. Its search and weights both differ from 3.1. The results cannot isolate a training effect or predict a local player's rating. Neither arm used a newly trained Autopilot checkpoint. 4.5 became the default after the separate five-rating confirmation passed.

Use a fresh output directory for each new match. With dependencies installed and GAMBIT_CONFIRM unset, run from the project root.

```powershell
node tools/match491.js src/treeWeights.json runs/new-match/champion
node tools/match491.js models/mcts-v4.5.json runs/new-match/student
node tools/verifyLocalMatch.js runs/new-match
```

The verifier replays all games and checks the held-out positions. Repeat the two match commands in a fresh folder with GAMBIT_CONFIRM set to 1, then pass both folders to the verifier in order for the full promotion check. Limited-strength Stockfish can vary between runs.

## Windows and offline behavior

- All 97 Node tests passed. Go tests checked fresh and repeated installation, disposable registration, canceled removal, both removal paths including the running executable, preservation of a player file, diagnostics rotation, interrupted cache replacement and a real three-piece probe. The setup lifecycle test supplies dialog answers to the production setup function using a temporary folder and a separate current-user registry key.
- A temporary WebView2 window opened the embedded game, switched fullscreen on and off and decoded both audio assets. To repeat after a desktop build, set GAMBIT_WINDOW_TEST to 1 and run go test -count=1 . inside desktop. This requires an interactive Windows session.
- Offline Edge verified two-worker CPU play, pause and resume, Stockfish Lite, recovery from a damaged primary and mirror, training cancellation, pause, resume and history after reload. Display checks at 100%, 125% and 150% verified board sizing and simulated gamepad Start input. Physical controller input, speaker playback and GPU acceleration remain hardware checks. The isolated CI script also covers the actual installer dialogs.
- From the initial position at 300+3 with Jonathan playing White, three headless CPU first moves took 622, 606 and 593 ms. With an additional quiet self-play worker in a separate disposable profile they took 610, 600 and 613 ms. These wall times include the UI delay. The endurance browser was also running during this small comparison.

## Endurance

Run node tools/check_stability.js 480 with playwright-core resolvable by Node and Edge installed. It uses a snapshot of dist/Gambit.html, a disposable offline profile, 30-second rests and a bounded 50-game history. It checks cancellation, pause, resume, training decisions and reload, then records each round in runs/stability-*/events.jsonl. Creating a file named STOP in the relevant run folder ends the check at the next interval. A stopped, suspended or interrupted run cannot establish an eight-hour pass. Require a final passed event at or beyond 480 minutes. This exercises the portable game in Edge. Native lifecycle checks are separate.
