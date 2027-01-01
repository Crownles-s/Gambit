# Gambit 7.0.0

**Jonathan 8.0 is the default.** Switch to the included Jonathan 8.5 in **Train → Neural self-play → Jonathan engine**.

![The Gambit home screen with the castle, ivory knight and walnut queen](docs/landing.jpg)

**Windows x64 · one app for play, analysis and training.** Extract Gambit_Desktop.zip. Run Gambit-Setup-x64.exe and choose Yes, or open Gambit-Windows-x64.exe directly. Jonathan, Stockfish 19 Lite, openings and training tools are embedded. Windows needs WebView2. [Installation and recovery](docs/DESKTOP.md) · [Playing and training](docs/PLAY.md)

[Gambit 7.0.0](docs/RELEASE-7.0.0.md) · Use the setup guide for hardware recommendations, or open **Settings → Display** to choose a custom accent. Reset individual settings tabs at any time.

## Advanced Arena

Open **Arena → Advanced Arena** to watch Jonathan 8.0, 8.5 or your local model play Stockfish 19 Lite. Choose 1–1,000 games, colour assignments, openings and playback speed. Set Jonathan’s simulations, workers and time independently of Stockfish’s target Elo, time, depth and node limits.

For a benchmark, leave learning off and alternate colours. Each opening is played twice. The dashboard updates after every move and recalculates performance Elo after each complete pair. The estimate is specific to this opponent and search budget. **Benchmark history** keeps the latest 30 results. Save up to 16 presets per player. Loading a preset turns learning off. Frozen advanced series save completed games and checkpoint every 12 moves by either side for recovery when you next open Arena. **Stop** cancels recovery.

**Settings → Storage** shows data by category. Export valued games and models before deleting anything. The Windows desktop app can open its data folder in File Explorer. Recovery holds separate vaults for manual saves, daily use, upgrades and training. Clearing a category leaves these backups intact. Delete unwanted backups separately.

## Game controls

Press **P** to pause a local duel. This stops both clocks and cancels the current search and queued premoves. Resume starts a fresh search if it is Jonathan’s turn. Press **F** for a board-only view. Press **S** for settings. Press **F11** to switch between borderless and windowed play.

Use **Settings → Display** for menu size, motion, scenery and battery mode. **Board** includes high contrast and patterned markers. Complete one duel to unlock the Citadel pieces and ivory finish. **Jonathan** controls portraits, your crest and comments. **Audio** has separate sliders. Music and ambience start at zero. The speaker mutes every channel.

## Display controls

Gambit starts fullscreen on first launch. Press F11 or use the upper-right fullscreen button to switch to a window. Gambit remembers your choice. Escape also leaves fullscreen on the title screen. During a match Escape still clears premoves. To change monitors, switch to windowed mode, move Gambit and switch back.

Use your monitor’s native resolution and your preferred Windows display scale. The desktop board adjusts to the display pixel density. The castle and pieces use deliberately low-resolution pixel art.

Use the arrow keys on the title screen to select a game mode and Enter to open it. Gambit follows the system setting for reduced motion.

## Coach Jonathan

Open **Train → Coach Jonathan · 5 games**. Watch MCTS play Stockfish 1400 with alternating colors. The coach checks Jonathan’s choices. After each game the ledger shows which updates passed, which corrections were saved and how often they were reused. Compare probabilities on studied moves separately from the MCTS check on withheld positions.

- **Train → Neural training** selects a network and runs self-play.
- **Train → Train on files** imports PGN, gzip or Zstandard games and can use Stockfish labels.
- **Train → Check Forge policy** measures performance on 96 reference positions before and after applying your Forge training.
- **Arena → Quick match** includes preset benchmarks of 20, 100 or 500 games. Advanced Arena accepts custom series.
- **Kingdom → The Vault** backs up local progress and models.

No terminal, Python or external engine is needed for these features. Source-only research tools, private multiplayer hosting and the optional notebook remain in the developer repository.

## 4.9.3 · Daily practice and review

**Academy → Today’s lesson** resumes a personal set of due puzzles and recurring mistakes. **Kingdom → The Scout’s Ledger** charts rolling results and opening scores by color. In a review, **Compare lines** plays two variations in step. [Read the guide](docs/PLAY.md#todays-lesson).

## 4.9.2 · The Armoury

Try the interactive first lesson under **Guide**. Choose a board, piece finish or optional music under **Kingdom → The Armoury**. Moves, captures and results respond to the device’s reduced-motion setting.

## 4.9.1 · Jonathan’s training trial

See [all 1,000 games and the promotion decision](docs/v491/README.md). **Train → Neural self-play** shows the measured change and confidence interval. The search now avoids replaying the game to check the last pawn move. Untimed MCTS, Adaptive and Deep duels can consult Syzygy with your permission. [Run your own trial](docs/SETUP.md#16-repeat-the-491-trial).

## 4.9 · Keyboard and performance

Study boards keep focus as you play. Tab into a board, use the arrow keys and press Enter or Space to select a square. Opening search groups rapid input and includes a **Show more openings** button.

## 4.8 · Opening preparation and endgames

**Openings → Prepare a line** lets you explore continuations, check your own results, save a line or play from it. In **Endgames**, load up to seven pieces and choose **Check Syzygy** for a local lookup. The Windows app includes all three- and four-piece sets. Five pieces are an optional download. Link a local folder for six or seven. Online fallback requires consent. [Study guide](docs/PLAY.md#opening-workshop)

## 4.7 · Player progression

**Kingdom → The Scout’s Ledger** compares recent results, White and Black scores, opening families and phase quality. Select a recurring mistake to train it. [Read the scoring guide](docs/PLAY.md#kingdom--the-scouts-ledger).

## 4.6 · Coaching

Open **Turning points** in a review to jump to the biggest missed chances and practise the positions. The Academy prioritizes due reviews and new challenges from your duels.

## Neural self-play

**Train → Neural self-play** defaults to Jonathan 8.0 (1,024-wide NNUE, 128-channel CNN and learned fusion). Jonathan 8.5 and local training are also available. Choose one game, a series or continuous self-play. Stop whenever you like and undo the last training session if needed.

In the earlier 40-game comparison, 4.4 scored 23.5/40 and 4.5 scored 26.5/40. The estimated difference was +55.73 Elo (paired 95% interval -71.96 to +199.54). This earlier trial preceded the 4.5 promotion. [Read the results and replay all 120 games](docs/v45/README.md).

## Desktop and Lichess

Install Gambit from **Gambit-Setup-x64.exe** on Windows or use the portable builds. Local duels recover from mirrored saves. Use **About → Check for updates** to check GitHub for a newer stable release. Install updates manually.

The [Lichess panel](docs/DESKTOP.md#match-settings) adds optional session auto-accept, a 40-game history, one-click analysis and local Stockfish move memory.

## Start here

| Goal | First step |
|---|---|
| Desktop | Extract **Gambit_Desktop.zip** and follow the [desktop guide](docs/DESKTOP.md). |
| Play on Lichess | Choose **Lichess** and [connect a dedicated BOT account](docs/DESKTOP.md#lichess). |
| Play offline | Launch the Windows app. All local training and Stockfish analysis work offline. |
| Run the source | Extract **Gambit_Repo.zip**. Open the folder containing `package.json` and follow the commands below. |
| Play a friend | Choose **Friends → Pass and play** on one device, or [host a private room](docs/SETUP.md#private-rooms). |
| Train Jonathan | Choose **Train → Database** for local adjustments or follow the [Python training guide](docs/SETUP.md#9-automatic-neural-training) to change the base model. |

### Developer preview

With Node.js 24 installed, run these commands in the project folder. Windows PowerShell users can substitute `npm.cmd` for `npm`.

```sh
npm ci
npm run dev
```

Open the **Local** URL printed in the terminal. Keep that terminal open. Press **Ctrl+C** to stop. Run only `npm run dev` next time unless dependencies change. To create the standalone edition, run `npm run portable` and open `dist/Gambit.html`.

Already have a copy? [Back up your progress before updating](docs/SETUP.md#upgrade-an-existing-installation).

## New in 4.0

Queue premoves while Jonathan thinks. Right-click or press Escape to cancel. Use **Analyze → Explore** to test branches and highlight threats. **Kingdom → The Observatory** tracks your rolling score and opening results.

[Premoves and 3.5 coaching tools](docs/PLAY.md#premoves-against-jonathan) · [Windows app](docs/DESKTOP.md)

## Previous benchmark · Jonathan 3.4

Jonathan’s 3.1 baseline scored **157.5/500**. The 3.4 student scored **175.5/500**. The estimated difference was **+28.18 Elo** with a paired 95% interval from **-12.78 to +68.51**. The default at the time was **3.1**.

Choose **Train → Neural self-play → Jonathan engine → 8.0 · Neural fusion (default)**, then **Begin the duel → MCTS**. The 3.4 model learns openings from one million games and tactics from Stockfish. Try **Openings → Mate in one** for 22 of the teacher’s positions, or **Endgames → Bishops** to practice the two-bishop finish.

[Match results and all 1,500 games](docs/distill/README.md) · [Retrain from bundled samples](docs/SETUP.md#13-reproduce-34-on-your-own-computer) · [Previous benchmark](docs/residual/README.md)

## Features from 3.0

- **Kingdom → The vault** backs up every local player and both shared models in one file.
- **Begin the duel** adds timed games, Adaptive play and experimental Monte Carlo tree search (MCTS).
- **Openings** includes spaced practice and offline pawn, rook and queen endings.
- **Arena → Series → Benchmark** estimates playing strength against a fixed Stockfish level with a 95% interval.
- **Train → Neural self-play** trains the experimental model through self-play updates. Measure results before assuming a strength gain.

See the [3.0 walkthrough](docs/PLAY.md#new-in-30) and [model and benchmark notes](docs/MODEL.md#experimental-tree-search).

## Pick a first session

- **Begin the duel → Elo** lets you choose Jonathan’s estimated strength. **Openings** starts a game from one of 3,865 named lines.
- **Arena → Climb to Max** plays a series against successively stronger Stockfish presets. Levels below 1320 simulate extra errors. A separate search teaches Jonathan during play.
- **Analyze → Retry move** lets you replay a mistake. **Academy** keeps practice positions. **Kingdom** stores local profiles, ranks, boards and archives.

The shipped policy learned from 21,639 rated Lichess games across two runs, following historical training and self-play. A target strength, a game-review estimate and a measured playing rating are different quantities. See [model results and limits](docs/MODEL.md).

## Documentation

- [Windows and developer setup](docs/SETUP.md) covers prerequisites, validation, multiplayer, GitHub and deployment.
- [Player’s guide](docs/PLAY.md) covers the board, Arena, Forge, profiles and backups.
- [Position inspector](chess_position_inspector/README.md) · [Dataset builder](chess_dataset_builder/README.md) · [Neural training](chess_ml_baseline/README.md) · [UCI engines](chess_uci_adapter/README.md)
- [Training notebook](Train.ipynb) uses the small teaching model. The app already has trained weights.
- [Credits, sources and licenses](docs/CREDITS.md) also appear under **About**. Third-party notices cover the components they identify.

## Verify and publish

Run `npm test` to check the browser logic and room rules. Run `npm run build` then `npm start` to serve the built app and rooms at [127.0.0.1:4173](http://127.0.0.1:4173/). Each build replaces `dist/`. The desktop build embeds the internal HTML and assets.

The archive contains a single Git repository. [Upload instructions](docs/SETUP.md#4-upload-the-one-repository) cover an empty GitHub repository and the supplied Windows release workflow. Private rooms need the Node service.
