# Gambit 3.2.0

Play Jonathan, review a game or watch him train against Stockfish. Gambit runs chess calculations on your device. The optional Node server connects friends in private rooms.

![The Gambit home screen with the castle, ivory knight and walnut queen](docs/landing.jpg)

## Start here

| Goal | First step |
|---|---|
| Play offline | Open the separate **Gambit.html** download in a desktop browser. It includes Stockfish 19 Lite. |
| Run the source | Extract **Gambit_Repo.zip**. Open the folder containing `package.json` and follow the commands below. |
| Play a friend | Choose **Friends → Pass and play** on one device, or [host a private room](docs/SETUP.md#private-rooms). |
| Train Jonathan | Choose **Train → Database** for local adjustments or follow the [Python training guide](docs/SETUP.md#9-automatic-neural-training) to change the base model. |

With Node.js 24 installed, run these commands in the project folder. Windows PowerShell users can substitute `npm.cmd` for `npm`.

```sh
npm ci
npm run dev
```

Open the **Local** URL printed in the terminal. Keep that terminal open. Press **Ctrl+C** to stop. Run only `npm run dev` next time unless dependencies change. To create the standalone edition, run `npm run portable` and open `dist/Gambit.html`.

Already have a copy? [Back up your progress before updating](docs/SETUP.md#upgrade-an-existing-installation).

## MCTS in 3.2

Jonathan 3.1 scored **139.5/500** and the 3.2 residual model scored **148.5/500** against five Stockfish 19 Lite settings. The estimated change was **+15.25 Elo** with a paired 95% interval of **-23.99 to +53.05**. The default MCTS network is **3.1**.

The new model adds 250,000 rated games, 10,000 self-play games and three residual layers. Choose **Train → Neural self-play → Active network** to compare the bundled models or resume local training.

[Results and all 1,000 games](docs/residual/README.md) · [Repeat the experiment](docs/SETUP.md#12-repeat-the-32-experiment) · [Previous benchmark](docs/mcts/README.md)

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

- [Windows, macOS and Linux setup](docs/SETUP.md) covers prerequisites, validation, multiplayer, GitHub and deployment.
- [Player’s guide](docs/PLAY.md) covers the board, Arena, Forge, profiles and backups.
- [Position inspector](chess_position_inspector/README.md) · [Dataset builder](chess_dataset_builder/README.md) · [Neural training](chess_ml_baseline/README.md) · [UCI engines](chess_uci_adapter/README.md)
- [Training notebook](Train.ipynb) uses the small teaching model. The browser already has trained weights.
- [Credits, sources and licenses](docs/CREDITS.md) also appear under **About**. Third-party notices cover the components they identify.

## Verify and publish

Run `npm test` to check the browser logic and room rules. Run `npm run build` then `npm start` to serve the built app and rooms at [127.0.0.1:4173](http://127.0.0.1:4173/). Each build replaces `dist/`. Copy any standalone file you want to keep before rebuilding.

The archive contains a single Git repository. [Upload instructions](docs/SETUP.md#4-upload-the-one-repository) cover an empty GitHub repository and the supplied Pages workflow. Static hosting supports offline-style play. Private rooms need the Node service.
