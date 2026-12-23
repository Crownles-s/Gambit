# Set up Gambit 4.9.3

[Player’s guide](PLAY.md) · [Build and verify](#3-verify-and-build) · [Multiplayer](#private-rooms) · [GitHub](#4-upload-the-one-repository) · [Python](#6-optional-python-and-notebook-setup) · [Troubleshooting](#troubleshooting)

## 1. Choose how you want to play

| What you have | What you need | Where to start |
|---|---|---|
| The separate `Gambit.html` download | Desktop browser with JavaScript and WebAssembly | Double-click the file. The first screen should show Gambit and **Begin the duel**. |
| `Gambit_Repo.zip` | Node.js 24 with npm, internet for the first dependency install | Extract the ZIP and follow the steps below. |
| A built `dist/` folder | Node.js for the included room server, or a static web host for solo play | See [private rooms](#private-rooms) or [Pages](#5-publish-on-github-pages). |
| A notebook or neural training task | Python 3.12 and the project environment | Start at [section 6](#6-optional-python-and-notebook-setup). |

### Windows 11 and VS Code

1. Install [Node.js 24](https://nodejs.org/) with npm. Close and reopen VS Code so the terminal sees the new tools. Git is optional until you work with version history.
2. Right-click `Gambit_Repo.zip` and choose **Extract All**. In VS Code choose **File → Open Folder**. Open the inner **Gambit** folder where `package.json`, `package-lock.json`, `index.html`, `src` and `models` sit together.
3. Open **Terminal → New Terminal** in VS Code. In PowerShell run the following commands one line at a time. The first should print `True`.

```powershell
Test-Path .\package.json
node --version
npm.cmd --version
npm.cmd ci
npm.cmd run dev
```

`npm.cmd` works independently of PowerShell’s script execution policy. In later sections, use `npm.cmd` wherever the command starts with `npm` if necessary.

### macOS and Linux

Install Node.js 24. Extract the ZIP and open Terminal inside the directory containing `package.json`. If you opened this directory in VS Code, use its integrated terminal.

```sh
ls package.json package-lock.json
node --version
npm --version
npm ci
npm run dev
```

### Confirm the first launch

- Node should report `v24.x`. The project minimum is 22.12.0. Run `npm ci` from the lockfile once per fresh checkout and after dependency changes. It replaces the local dependency folder. The Stockfish package includes large engine files, so allow time for download.
- Follow the **Local** URL printed by Vite, usually [localhost:5173](http://localhost:5173/). If that port is busy, use the one shown in your terminal. Keep the terminal running. The repository’s `index.html` needs this server.
- Select **Begin the duel → White → Gentle → Begin the duel**, play e2 to e4 and wait for Jonathan’s reply. Then test **Analyze**. Portable play uses Stockfish Lite. The web edition can fetch the full Stockfish files from its own server.
- Press **Ctrl+C** in the terminal to stop the server. Next time run `npm run dev` in the same folder. Use a consistent URL to keep browser saves together. Back up [games, lessons and model adjustments](PLAY.md#what-to-back-up) before moving files or changing origins.

### Upgrade an existing installation

1. For Gambit 3 or newer, use **Kingdom → The vault → Back up all**. For older versions, finish training and [export your games, lessons and neural adjustments](PLAY.md#what-to-back-up). Switch profiles to save each player’s lessons. Export the shared Forge model once.
2. For standalone play, keep a copy of the old HTML and close the old tab. Open the new file in the same browser. Local file storage can vary by path and browser. Check **Kingdom** and **Train** before importing anything.
3. For the ZIP, extract into a fresh folder. Keep your previous repository, local commits, training data and custom checkpoints intact. Follow the installation steps above. Use the same scheme, host and port to access existing browser saves.
4. With a vault file, use **Restore all** only if you want to replace the destination profiles. With legacy backups, if lessons are missing, select the intended profile and restore its lesson file. Import a compatible Forge model only if needed. Check that the game starts and the learned counts look right before removing the old copy.

## 2. Start a game or practice a line

- Pick a side and difficulty. If you choose Black, Jonathan moves first. White and Black refer to the cream and dark brown armies.
- Choose **Openings**. Search for a name like Najdorf, a code like B90, or a numbered line like `1. e4 c5`. Press **Play from here**, check the side shown in setup, choose difficulty and confirm **Auto-play opening**. The final position appears with your army facing you. In untimed games Undo stops at that position. For Fool’s Mate and Sea-Cadet Mate, play the final mating move yourself.
- Tap or drag a piece. On a keyboard, Tab into the board, use arrows to navigate, Enter to select and Escape to clear. Move the king two squares to castle. Choose a piece in the promotion dialogue.
- The opening label updates by position. **Last opening** means the current board has left the recorded lines. Click the label to explore the family. PGN includes the played line and ECO information when available.
- Return home to pause. Resume restores the latest game saved on that browser and origin. Starting a new game replaces it. Threefold repetition and the fifty-move rule end games automatically. The default is untimed. Pick **Chess clock** before starting a duel to time both sides. See [clocks and Adaptive play](PLAY.md#timed-duels-and-adaptive-play).

### Give Jonathan more time

**Deep** is the default for new players. In an untimed game, the adaptive **Time per move** setting spends three seconds and searches for seven more when the leading move changes at least twice from depth nine onward. Fixed budgets run from 1 to 60 seconds. The first Deep move may take longer while the full engine loads. On slower or memory-limited devices use the included portable edition or switch to Classic. Stop an active search with Undo where available or return home.

The site downloads the selected engine from its own host. The engine works on your CPU. The local Vite server sets the isolation headers needed for multiple threads. Ordinary static hosting uses one thread unless the host supplies both `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` in a secure context. Serve `.wasm` as `application/wasm`. The build stages the full threaded, full single-threaded and Lite engines from npm. Allow about 200 MB for the deployed files. Never commit `node_modules` or `public/stockfish`.

### Teach a position

1. Play a line or start with **Openings**. Wait for Jonathan to finish moving.
2. Choose **Train → Self-play**. Set **Start from** to **Current game**, then choose **Start self-play**. You can also pick a random opening or the starting position.
3. Set **Auto-train** to one game, 5 games, 20 games or **Until stopped**. Each session runs for up to 100 half-moves per game. After the first game Jonathan selects fresh openings. This mode teaches the local move memory. Keep the tab and training dialog open.
4. Watch the saved position count and the latest move. Close or stop at any time. The original game stays intact. Deep also saves its own analyzed replies during normal play.
5. Use **Classic** to check learned moves against tactical search, **Gentle** to try the adapted network or **Deep** for fresh analysis. To reset the local examples, choose **Train → Clear learned moves → Confirm clear**.

The browser stores up to 2,048 examples for this site and browser profile. Clearing site data, changing ports or renaming a local HTML file may lose access. If storage is blocked, learning lasts for the session. Use one training tab at a time. Games and lessons are never sent to a training server.

Choose **Train → Self-play → Back up** to download `Jonathan-lessons.json`. On a new device or after upgrading the HTML file, use **Train → Self-play → Restore**. The app validates the backup and merges it using the same depth rules as local training. A backup contains position records only. Export games separately with PGN.

### Arena strength and teaching

The [Arena guide](PLAY.md#watch-jonathan-against-stockfish) covers playback, series and saving. Both Stockfish 19 WASM builds in the repository advertise a UCI Elo range of 1320–3190. At 400–1200, Gambit starts from the lowest native setting and sometimes picks another legal move. Jonathan’s lower levels sample his policy with increasing randomness. Higher levels use the learned move or an engine-assisted choice, with assistance increasing up the ladder. Max searches up to 125,000 nodes per turn with the strength limit disabled. The hosted app attempts the full build for Max or a climb and can fall back to Lite. No preset is a certified rating.

The teacher uses a separate Lite instance with a 16,000-node budget. When Jonathan differs, it checks his move with an 11,000-node search. A materially worse choice or missed forced mate can produce a correction. Only a new or improved correction counts. Training updates local neural adjustments using the teacher’s choice, including positions where Jonathan already agreed. Weak opponent moves are never teacher targets. The packaged base network remains unchanged. Stopping mid-game preserves saved position lessons and the last completed game’s weights. The paired **Test against original** under Database is separate from Arena matches.

### Train from local databases

Open **Train → Database**. Select any number of PGN files or PGN text files, including gzip and Zstandard archives. Select **Train from games**. Keep the window open. The browser can process files larger than RAM by reading one chunk at a time. Decompression windows still need memory. See the [usage guide](PLAY.md#the-forge--train-from-your-own-database) for checkpoints and storage. The 600 half-move analysis limit applies only to the single-game review tool. Database imports skip individual games with more than 16,384 half-moves to bound memory for malformed records. For reliable separation, include a result such as `*` after each game. Use standard chess and PGN headers for custom FENs.

### Review a duel

1. Select **Analyze** on your turn or **Analyze game** at the end. The hosted version uses full Stockfish 19 with a Lite fallback. The portable HTML uses Lite. Stockfish runs on your own device.
2. Pick a graph bar or table row. The board shows what was played. **Show best** switches to the engine alternative. Use the left and right arrow keys to step through positions. Flip the board to study the other side.
3. **Deeper review** increases the node budget from 36,000 to 140,000 per initial search. The report may take longer on slower machines. See **Move symbols** for the legend. Evaluation scores favor White when positive. A signed M indicates a forced mate.
4. **Study on board** revisits the position before a selected move from your duel. Use **Train → Reviewed position** to practice it. **Return to game** restores your live position and keeps the PGN intact. **Review last duel** reopens the last finished game until a new game starts.

### Analyze another game

From the home screen select **Analyze**. Paste one PGN, choose a PGN or text file, or type a move list such as `1. f3 e5 2. g4 Qh4#`. Use standard chess notation and one main line of up to 600 half-moves. Imported games remain separate from the current duel and Jonathan’s lessons. Custom starting positions use the PGN SetUp and FEN headers.

### Automatic lessons

After checkmate, resignation or a draw, Gambit queues the finished duel. The result dialog shows progress. Reviewing a completed game continues if you close the report. You can play another game while it runs. Interrupted jobs restart on the next visit to the same browser origin if storage is available. If local storage is blocked, leave the tab open. Use **Train → Clear learned moves** to remove corrections and cancel pending learning. Use **Back up** before moving the HTML file or changing browsers.

The review displays a rough Elo comparison separately for each side after eight non-forced decisions outside the recognized opening. An early mate may end the game before either player has a range. See [how the estimates work](MODEL.md#analysis-and-elo-comparisons) for limits.

### Private rooms

The Node service runs one in-memory room list. Build the app with `npm run build`, then run `npm start`. The default address is `127.0.0.1:4173`. For two computers on a trusted home network, first stop the local server with **Ctrl+C**. Run this in PowerShell on the host after building.

```powershell
$env:HOST = "0.0.0.0"
$env:PORT = "4173"
npm start
```

Close that PowerShell terminal after the session to discard the host and port settings. For macOS or Linux use `HOST=0.0.0.0 PORT=4173 npm start`. Both players should browse to the same host address, for example `http://192.168.1.20:4173/` if that is the host computer’s LAN address. Choose **Friends**, share the host’s room code privately and have the second player join. To test on one computer use two browser profiles. Only the first guest can take Black. Closing the Friends dialog pauses polling. Reopen it to catch up. After a reload, use **Rejoin** in the same tab.

For remote play, use one persistent Node process with HTTPS at the hosting service or reverse proxy. Route both the web app and `/api/room` to that process. Configure the host binding and port for your provider. Run only the built app for hosted games. Rooms are intended for private games with friends. There is no account service or abuse protection for a public lobby. Moves go to the host for legal validation. The room store is limited to 256 tables. Rooms expire two hours after the last move or join, or when the process stops. Finished games are archived locally for clients that receive the result. A static host has no room server.

## 3. Verify and build

Stop the development server with **Ctrl+C**, then use the same project directory. Choose the output you need.

| Command | Expected result |
|---|---|
| `npm test` | Node’s test report ends with zero failures. |
| `npm run build` | A deployable website in `dist/`, including workers, weights and notices. |
| `npm run portable` | Rebuilds the site and adds `dist/Gambit.html`. Copy that single file to keep an offline edition. |
| `npm start` | Serves the existing build with the room service at [127.0.0.1:4173](http://127.0.0.1:4173/). |
| `npm run preview` | Local Vite preview of the last build. Stop other servers on port 4173 first. |
| `npm run benchmark` | A dated folder under `runs/` with a puzzle report and games against a capture-first opponent. An asterisk means the game hit the move cap. |

Each build replaces `dist/`. Both production commands generate the portable file. For a standard verification run use the following commands.

```sh
npm test
npm run portable
npm start
```

For a second device, follow the [LAN binding instructions](#private-rooms) first. To test offline, open `dist/Gambit.html` directly and start an Arena match. Check **About → Download license notices** in both editions.

### Optional browser checks

Leave `npm start` running in terminal one. In terminal two, open the project root and select the [Python environment](#6-optional-python-and-notebook-setup). These scripts automate real games, so expect them to take longer than the unit tests. If using PowerShell with no activated environment, substitute `.\.venv\Scripts\python.exe` for `python`.

```sh
python -m pip install playwright
python -m playwright install chromium
python tools/check_browser.py
python tools/check_teacher.py
python tools/check_arena.py
python tools/check_database.py
python tools/check_forge.py
python tools/check_browser.py http://127.0.0.1:4173/
python tools/check_kingdom.py
python tools/check_release.py --extended
```

If you already have a compatible Chromium executable, use `--browser` followed by its full path instead of installing another browser.

### Install on desktop or phone

1. Run `npm ci`, `npm run build`, then `npm start` in the extracted project folder with Node.js 24. Keep the terminal open for the initial visit.
2. Open [the local site](http://127.0.0.1:4173/) in Chrome or Edge. For phones use an HTTPS deployment of the complete `dist/` directory. The development server does not register the offline worker.
3. Open **Guide** and wait for the offline installation note. Use the browser’s **Install app** action if offered. On iOS use Safari’s **Share → Add to Home Screen**. Browser support varies.
4. Launch Gambit once, close it and test offline. The installed app opens the bundled Stockfish Lite edition. Use the hosted home page for full Stockfish and private room hosting. Browser storage remains specific to the origin and profile. Use the Kingdom vault to move progress between devices.

The single downloaded HTML also runs directly without installation. Moving between a file and the website can change which saved games are visible. The service worker caches only the portable edition, its manifest and icons. Close open tabs and reopen the hosted page after updating. Clear site data only after exporting your vault.

### Release checks

Run `npm test`, `npm run build` and `node tools/check_size.js`. The size check flags a portable file over 7 MiB or missing embedded assets. For the focused browser checks install Playwright with `python -m pip install playwright` and `python -m playwright install chromium`. Keep `npm start` running in another terminal and run `python tools/check_ui.py --server http://127.0.0.1:4173/`. The test controls Jonathan’s reply timing, exercises the actual board input and checks branch evaluation with Stockfish.

The release workflow runs on a pushed tag beginning with v. After tests pass it prepares a GitHub release draft with the portable HTML. Review the draft before publishing. Pushing a branch alone does not create a release.

## 4. Upload the one repository

Install [Git](https://git-scm.com/downloads). The ZIP contains a Git repository on `main` with history and tags. Keep its hidden `.git` folder when extracting. Check the following first.

```sh
git status --short --branch
git log -1 --oneline
git remote -v
```

In a fresh archive, the three commands show a clean `main` branch, the latest commit and no remotes. If a remote appears, check its owner and URL before pushing. Keep local game files under ignored `data/` and generated training outputs under `runs/`. Avoid committing private files, `.venv/`, `node_modules/`, `dist/` or generated engine files.

### Create a new private repository

Use this route when you have [GitHub CLI](https://cli.github.com/) and the destination does not exist. The create command uploads your commits. The final command includes the release tags.

```sh
gh auth login
gh auth status
gh repo create Gambit --private --source=. --remote=origin --push
git push origin --tags
```

### Connect an existing empty repository

Use this route only if the remote repository is empty and no local `origin` exists. Replace `YOUR-USERNAME` with the repository owner. If the remote has commits, inspect them before merging. Do not overwrite its history.

```sh
git remote add origin https://github.com/YOUR-USERNAME/Gambit.git
git push -u origin main
git push origin --tags
```

Verify the remote with `git remote -v` and check the latest commit and tags on GitHub. [GitHub CLI reference](https://cli.github.com/manual/gh_repo_create)

## 5. Publish on GitHub Pages

1. In the repository’s Settings → Pages → Build and deployment, set Source to **GitHub Actions**. Availability for private repositories depends on the account plan. Review the intended site visibility before deploying.
2. Open Actions → **Test and publish** → Run workflow. Select `main`. The workflow tests, builds and publishes the static site on a manual run. Pushes and pull requests run the web checks without publishing.
3. Open the deployment URL from the completed workflow. Test a fresh game, the B90 opening and PGN export. The app uses relative asset paths so a project subdirectory works.
4. After future changes, commit and push, then run the workflow again to publish. The same `dist/` folder from `npm run build` also works on a static host with JavaScript, binary and JSON files enabled.

[GitHub Pages publishing settings](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## 6. Optional Python and notebook setup

Use Python 3.12 for the commands below. The browser does not require Python. You need Python for the inspector, dataset tools, PyTorch, UCI adapter and optional browser tests. Use a writable project folder. A full training install can occupy several gigabytes.

### Windows PowerShell

Install [Python 3.12](https://www.python.org/downloads/) with its launcher. Run from the folder containing `pyproject.toml`. The commands call the project interpreter directly.

```powershell
py -3.12 --version
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install "torch>=2.6,<3" --index-url https://download.pytorch.org/whl/cpu
.\.venv\Scripts\python.exe -m pip install -e ".[notebook]"
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

If `py` is missing but `python --version` reports Python 3.12, use `python -m venv .venv`. For every later command starting with `python`, use `.\.venv\Scripts\python.exe` instead. No activation or policy change is required.

### Linux and macOS

```sh
python3.12 --version
python3.12 -m venv .venv
source .venv/bin/activate
```

On Linux, install CPU PyTorch first. On macOS skip this command and let the editable installation below resolve the platform build.

```sh
python -m pip install "torch>=2.6,<3" --index-url https://download.pytorch.org/whl/cpu
```

On both platforms finish with the following commands. In a fresh terminal run `source .venv/bin/activate` again or use `.venv/bin/python` explicitly.

```sh
python -m pip install -e ".[notebook]"
python -m unittest discover -s tests -v
```

The test run should finish with `OK`. If you want only the command-line tools, use `python -m pip install -e .` instead of the notebook extra. Use `python -c "import sys; print(sys.executable)"` to check which interpreter is active.

### First run without external data

```sh
python -m chess_position_inspector --demo
python -m chess_dataset_builder --input chess_ml_baseline/demo.pgn --output runs/first-data --format both --validation-percent 20
python -m chess_ml_baseline train --dataset runs/first-data --output runs/first-fit --epochs 2 --batch-size 64
python -m chess_ml_baseline uci --checkpoint runs/first-fit/policy.pt
```

Expect the legal promotion `a7a8n`, a dataset split into 18 training and two validation games, then a saved `policy.pt`. The last command waits for UCI input. Follow the [UCI handshake](../chess_uci_adapter/README.md). Use a fresh output folder for each repeat. To play Jonathan’s shipped policy, use `models/jonathan.pt` as the checkpoint.

### Run the notebook

In VS Code install the Python and Jupyter extensions from Microsoft. Open [Train.ipynb](../Train.ipynb), choose **Select Kernel → Python Environments**, choose the interpreter in this project’s `.venv` and run all cells. Keep `dataset_override = None` for the first run. A successful run prints a legal UCI move and saves an example checkpoint under a new `runs/baseline-*` folder. To reuse the sample dataset above, set `dataset_override = Path("runs/first-data")` and restart the kernel before running all cells. The notebook trains the smaller demonstration network. For the deployed spatial model use sections 8 or 9.

### Check a candidate safely

To inspect the binary export without changing the shipped files, create `runs/` if necessary, then run `python -m chess_ml_baseline.export models/jonathan.pt runs/check.bin`. For routine full-model upgrades, use section 9. Manual promotion replaces three tracked files. Keep a backup of `models/jonathan.pt`, `public/policy.bin` and `tests/torch.json` first. After evaluating a compatible spatial candidate, copy it to `models/jonathan.pt` and run the following from the project root.

```sh
python -m chess_ml_baseline.export models/jonathan.pt
python -m tools.reference
python -m unittest discover -s tests -v
npm test
npm run portable
```

If a check fails, restore the three backed-up files together and rebuild. The browser adjustments are local to each user and can be reset separately.

## 7. Train the historical model with self-play

Historical checkpoints are excluded from the current release. For sections 7 and 8, retrieve only the base you need from the included Git history. Run the following from a clean checkout. Omit any path you do not need. Remove the restored copies after the experiment.

```sh
git restore --source=v4.9.0 --worktree -- models/historical.pt models/v1.4.pt
```

This optional workflow uses the older model in `models/historical.pt`. For the shipped spatial architecture use section 8. To transfer a newly refined historical checkpoint, pass it as `--base` in section 8.

After npm and Python setup, run the following from the repository root. These commands create new data under `runs/`. They leave the installed weights untouched.

```sh
python -m chess_ml_baseline.selfplay --seed 83 --games 48 --nodes 1500 --plies 100
python -m chess_ml_baseline.refine --games runs/selfplay.jsonl --output runs/candidate
```

For a historical accuracy check, add `--replay runs/history` to the second command after building a representative historical dataset under that path. Without it, training uses only self-play. Pass `--engine "path/to/stockfish"` to the first command for a native UCI engine. Larger node budgets take longer. For another run choose a new JSONL file using `--output` on selfplay and `--games` on refine. Pick a fresh refinement directory too.

Inspect `runs/candidate/metrics.json`. An eligible epoch must improve validation loss, maintain initial validation top-1 accuracy and allow at most a 0.2 percentage point drop on historical validation when available. If no epoch passes, the trainer selects epoch zero and writes no candidate. Compare the untouched test results and play test matches. If selected, use `runs/candidate/candidate.pt` as the historical starting point for section 8. Only the resulting spatial model belongs in the browser promotion step. Use fresh openings for future evaluations. The included run and reproduction commands are in [MODEL.md](MODEL.md).

## 8. Train on Lichess games

Use the Python setup in section 6 and run commands from the repository root. The web app already ships with trained weights. Download only if you want to repeat training. Create the `data` folder in the project root. Rename each download to the short filename shown below. Place these standard-rated CC0 exports under `data/` with the indicated names.

- [2013-01.zst](https://database.lichess.org/standard/lichess_db_standard_rated_2013-01.pgn.zst)
- [2013-02.zst](https://database.lichess.org/standard/lichess_db_standard_rated_2013-02.pgn.zst)
- [2013-03.zst](https://database.lichess.org/standard/lichess_db_standard_rated_2013-03.pgn.zst)

Keep the files compressed. Select an unused output directory for each stage.

```sh
python -m chess_ml_baseline.corpus --train data/2013-01.zst data/2013-02.zst --holdout data/2013-03.zst --workers 5 --output runs/corpus
python -m chess_ml_baseline.spatial --dataset runs/corpus --base models/historical.pt --epochs 6 --threads 3 --output runs/spatial
```

Compare `runs/corpus/manifest.json` with the [release manifest](lichess-manifest.json). Check `runs/spatial/metrics.json` for validation and test scores. To promote a candidate, preserve the current checkpoint and follow section 6 with `runs/spatial/candidate.pt`. Run `python tools/compare.py` to compare the installed model against the older policy. It writes `runs/comparison.pgn`. The repository must be installed in editable mode for this command.

For additional training, supply new months to `--train`, a separate later month to `--holdout` and `--base models/jonathan.pt` to continue from the deployed network. Use new evaluation games for each round. Limit a first trial with `--cap 500` per training month, lower `--workers` on smaller machines and keep the rating filter with `--rating 1800`. Use `--cap 0` to include every eligible training game. The builder queues small batches, deduplicates on disk with a temporary SQLite index and writes training shards of up to 32,768 positions each. The trainer reads one shard at a time. The evaluation archive supplies up to 1,800 filtered games for validation and testing. Allow substantial free disk space for large archives. The model accepts up to 96 candidate moves in this training pipeline. Browser and UCI inference score all legal moves.

## 9. Automatic neural training

For permanent changes to the model, complete the Node and Python setup first. On Windows, double-click `Train-Jonathan.cmd` in the repository. On any platform use the project interpreter from the repository root.

```sh
python -m chess_ml_baseline.auto --rounds 1
```

The launcher runs one round by default and then exits. It does not install a scheduled task. A small first run can use `python -m chess_ml_baseline.auto --workers 2 --cap 500 --epochs 1`. Even a small test downloads two complete months and advances the month cursor after a completed evaluation.

Each round downloads two consecutive CC0 standard rated months into `data/`. It starts with August and September 2013 and remembers the next pair in `models/auto.json`. The first month supplies training games. The second supplies separate validation and test games. The default filters retain both players rated at least 1,800, cap training at 6,500 eligible games and run four epochs using three workers. Use `--cap 0` to lift the monthly training game cap. Use `--rounds 3` to continue unattended for three rounds or reduce load with `--workers 2 --cap 1500`. Each round requires disk space for two complete archives and intermediate tensors. Newer archives can be much larger. Run one trainer at a time.

The candidate must beat the installed model on test loss and top-1 accuracy, while matching or improving top-5 accuracy. The best validation epoch is checked on at least 1,000 test positions. A rejected model remains in `runs/auto`. A passing model replaces the local weights and browser fixtures, runs the JavaScript tests and builds `dist/Gambit.html`. The trainer saves the prior model under the attempt’s `fit/previous` directory and restores the model files on a test or build failure. If the build failed, rebuild after resolving the error. Back up any custom changes before training. No changes are pushed to GitHub. The trainer exits after the requested rounds. Play the new file in `dist` and use **Train → Self-play → Restore** for your saved lessons.

## 10. Experimental model and endgame data

These optional commands use the repository root. Both downloads already contain the network and tablebases.

After `npm ci`, run one of these Node commands with a new output path. The arguments are games, output file, starting weights or `new`, and simulations per move. The first continues the shipped MCTS weights. The second repeats the original 3.0 warm start and self-play recipe. Training runs on the CPU.

```sh
node tools/reinforce.js 8 runs/candidate-tree.json src/treeWeights.json 16
node tools/reinforce.js 24 runs/rebuilt-tree.json new 12
```

Each completed game writes the candidate to the chosen path. To test one in the app, back up `src/treeWeights.json`, copy the candidate over that file, run `npm test` and `npm run portable`, then open the build in a clean browser profile. Choose **Train → Neural self-play → Active network → 3.1 · Established champion** to select your replacement. The displayed benchmark is the release measurement and will not update for a custom checkpoint. Compare both versions in the same [benchmark](PLAY.md#measure-jonathan). Restore the original if needed. This workflow is independent of the Python spatial trainer.

To regenerate the offline endgames, install a C++17 compiler accessible as `g++` and use the Python environment from section 6. Run `python tools/endings.py`. It rewrites `src/endingData.json`. Expect maximum distances of 32 plies for the rook and 20 for the queen. Run `npm test` and rebuild. No extra data download is needed.

## 11. Repeat the 3.1 training and matches

The download already includes both networks. For a complete rerun use the Node and Python environments from sections 1 and 6. Place the [January 2013 archive](https://database.lichess.org/standard/lichess_db_standard_rated_2013-01.pgn.zst) in `data/2013-01.zst` without extracting it. Use the original file because the script checks the archive checksum. Leave at least 4 GB of working disk space and several GB of free memory for features, PyTorch and workers. Choose an unused output directory.

```sh
npm ci
python tools/treeExperiment.py data/2013-01.zst runs/experiment --workers 4
```

The runner uses up to eight parallel jobs. Choose `--workers 1` for lower CPU use. It plays the baseline, prepares the samples, fits the two heads, runs eight self-play branches, averages their parameters, plays the second match, validates the networks and replays all PGNs. The fixed search budget makes the matches CPU intensive. Stockfish’s limited-strength choices can vary across runs.

Compare `runs/experiment/report/results.json`, `before.pgn` and `after.pgn` in that report folder with the [bundled comparison](mcts/README.md). `runs/experiment/after.json` contains your new candidate. The script leaves the deployed models untouched.

## 12. Repeat the 3.2 experiment

Use Linux or Ubuntu in WSL, with Node 24, Bash, Python 3.12, the environment from section 6 and at least 12 GB of free space. The run starts up to ten matches and ten Stockfish workers at once. Use a machine with 12 GB or more RAM. Run from the repository root in a fresh terminal. Skip the archive downloads you already have.

```bash
source .venv/bin/activate
npm ci
mkdir -p data
base=https://database.lichess.org/standard/lichess_db_standard_rated
curl -fL --retry 3 "${base}_2013-01.pgn.zst" -o data/2013-01.zst
for month in {01..08}; do
  curl -fL --retry 3 "${base}_2015-${month}.pgn.zst" -o "data/$month.zst" || break
done
python -c "import torch; print(torch.__version__, torch.cuda.is_available(), torch.backends.mps.is_available())"
bash tools/experiment32.sh runs/repeat32 data
```

The trainer tries CUDA, Apple MPS and CPU in order. For NVIDIA use a CUDA-enabled PyTorch installation matching your driver. To force a device, prefix the final command with `GAMBIT_DEVICE=cuda` or `GAMBIT_DEVICE=cpu`. An unavailable forced accelerator will fail at the fitting stage. Only the tensor fit runs on an accelerator. You can run `python tools/residualFit.py runs/repeat32` on a Mac with the same prepared feature files. Use the release's [selection manifest](residual/selection.json) with the original archive filenames above. The selector reads just the required prefixes and verifies the digest of the ordered sample.

Run in a new directory each time. The script first benchmarks 3.1, plays eight training branches, fits the residual model, reruns the match, then independently replays both PGNs. Expect different results from limited-strength Stockfish and different hardware. The output in `runs/repeat32/report` contains both PGNs, `results.json` and the automatically selected `champion.json`. The candidate is retained separately as `runs/repeat32/candidate.json`. Keep archived checkpoints in their experiment folders. Existing browser preferences take precedence over a changed default.

## 13. Reproduce 3.4 on your own computer

The [training bundle](distill/samples.zst) contains all 40,000 Stockfish labels, the frequency counts for one million opening examples and the compiled opening preferences. No archive download or Stockfish installation is needed for the bundled run. Use Python 3.12 and the environment from section 6. Run commands from the folder with `package.json`. Use a fresh output name each time.

### Train only

On Windows in PowerShell, after section 6, run

```powershell
.\.venv\Scripts\python.exe tools/v34/samples.py restore runs/my34
.\.venv\Scripts\python.exe tools/v34/distill.py runs/my34
Get-Content runs/my34/fit.json
```

On Linux, macOS or Ubuntu under WSL, run

```bash
source .venv/bin/activate
python tools/v34/samples.py restore runs/my34
python tools/v34/distill.py runs/my34
cat runs/my34/fit.json
```

The trainer tries CUDA, MPS and CPU in that order. Set `$env:GAMBIT_DEVICE="cpu"` in PowerShell or `export GAMBIT_DEVICE=cpu` in Bash to force CPU. Set it to `cuda` only with a compatible GPU and PyTorch installation. The trainer compares two learning rates over six epochs each. It writes `spatial.json`, `fit.json`, a numerical parity sample and tactical examples in the run folder. These commands leave the app unchanged.

### Train and benchmark

Use Linux or Ubuntu under WSL with Node 24, GNU coreutils, Bash, 12 GB RAM and 3 GB free storage for the bundled run. Use the Linux filesystem and create a Linux Python environment inside it. Keep the terminal open while up to ten match workers and ten Stockfish processes run.

```bash
source .venv/bin/activate
npm ci
bash tools/v34/experiment.sh runs/match34 data --bundled
cat runs/match34/report/results.json
```

The script copies the app and tools into `runs/match34/work`, runs the original champion for 500 games, fits the student, then runs 500 games with tactical reranking. Inspect `report/before.pgn`, `report/challenger.pgn` and `report/champion.json`. The champion descriptor refers to files in `work/models`. Keep these together. The release includes the first student trial as well. To reproduce that variant in a separate checkout, set `model["safety"]` to `False` in `tools/v34/export.py` before running the script with a new directory.

To regenerate the data too, download the eight January–August 2015 archives from section 12 as `data/01.zst` through `data/08.zst`. Reserve at least 12 GB of free space. Run `bash tools/v34/experiment.sh runs/fromPGN data`. Selection checks the ordered game identifiers and the separate teacher corpus digest. The bundled Stockfish 19 Lite engine labels up to 1,536 nodes per position. Limited-strength match play and accelerator math can vary between runs.

To regenerate the offline two-bishop table with a C++17 compiler named `g++`, run `python tools/v34/bishops.py`, then rebuild with `npm run portable`. Normal play needs no compiler.

## Troubleshooting

| Symptom | Action |
|---|---|
| PowerShell says scripts are disabled | Use `npm.cmd` and the full project Python executable instead of activating the environment. |
| npm cannot find package.json | Open the inner Gambit folder. Run `Test-Path .\package.json` or `ls package.json`. |
| Port 4173 is already in use | Stop the other preview or server with Ctrl+C. Start only one process on that port. |
| Private rooms unavailable | Use the URL served by `npm start` after building. Local files and GitHub Pages support pass and play. |
| Existing output directory error | Select an unused path under `runs/`. Keep the old run if you need its metrics. |
| Wrong notebook kernel | Select the interpreter under `.venv`, restart the kernel and rerun the first code cell. |
| Browser shows session only | Export weights, lessons and PGNs before closing. Try the same local server origin with storage enabled. |
| Board loads but Jonathan reports fallback search | Check the deployed `policy.bin` file, then reload. Rebuild if the binary has a different model version. |
| Opening catalogue unavailable | Reopen the library to retry and check that `openings.json` was deployed beside the HTML. |
| Browser blocks local module loading | Use the portable HTML or run the Vite preview server. |
| A worker fails | Use Retry. If a site policy blocks workers, allow the app’s local blob worker or try the portable edition. |
| Python import error | Select the installed virtual environment and run the editable installation from the directory containing `pyproject.toml`. |

## Desktop and Lichess

See the [desktop installation, BOT connection and build guide](DESKTOP.md).

## 14. Reproduce Jonathan 4.4 and 4.5

Use Node.js 24, the pinned dependencies from npm ci, and Python with python-chess installed. Run in a new output directory. Each match folder resumes existing numbered results. Do not reuse it for different settings or weights. The Bash commands work in Git Bash or Linux.

```bash
npm ci
mkdir -p runs/repeat45
node tools/controls.js runs/repeat45
bash tools/league45.sh runs/repeat45/original.json runs/repeat45/before 2
bash tools/league45.sh runs/repeat45/control.json runs/repeat45/control 2
node tools/train45.js docs/v45/extra.jsonl runs/repeat45 4
bash tools/league45.sh runs/repeat45/student.json runs/repeat45/after 2
python tools/report45.py runs/repeat45 runs/repeat45/report
```

For PowerShell run each league with one process using `node tools/match45.js WEIGHTS OUTPUT`, substituting the two paths from the corresponding Bash command. The final 2 in Bash is the process count. A single process takes longer. The match opponent has randomized limited-strength play, so scores will vary.

To generate additional teacher labels use `node tools/teacher45.js docs/selfplay.jsonl runs/repeat45/new.jsonl 1536`. Replace the first argument with a JSONL file containing a starting FEN in `start` and a list of legal UCI moves in `moves` on each line. Use an output path outside the release fixtures. Rerunning skips saved positions. Pass this label file as the first input to train45.js to fit a different candidate. The final training argument sets the number of seeded self-play games. The trainer writes fit.json and student.json to the specified directory and leaves shipped networks untouched.

## Model retention

Ship at most two built-in MCTS networks. Retain the established champion and the strongest supported challenger from comparable trials. Replace a slot instead of adding old entries to the picker. Promotion requires a larger multi-setting comparison with a positive lower confidence bound. Local training and its single undo checkpoint stay under the player’s control.

Historical weights are available in the Git history at v4.5.0. The 3.0 experiment needs that tag. The 3.4 and 4.4 controls are reconstructed from 3.1 parameters on demand. They match the old benchmark inputs byte for byte.

## 15. Release checks

Run the following from the project root after installing the pinned Node dependencies. The browser checks use Python with Playwright and Chromium.

```sh
npm test
npm run build
node tools/check_size.js
python -m pip install playwright
python -m playwright install chromium
python tools/check_workshop.py
python tools/check_coaching.py
python tools/check_training45.py
python tools/check_lichess.py
python tools/check_ui.py
```

The workshop test checks keyboard moves, retained board elements, rehearsal saving, mobile width, invalid FEN handling, move selection and undo. It uses a fixed tablebase reply by default. Set GAMBIT_LIVE_TABLE to 1 to test the public service with a sample pawn position. No Lichess account is needed for this lookup. Use the desktop guide for the Go tests. Verify the Windows installer separately on a Windows host.

## 16. Repeat the 4.9.1 trial

Use Node 24 with `npm ci`, Python 3.12 with `python -m pip install python-chess`, and Bash on Linux or WSL. Use a clean checkout because a successful promotion replaces `src/treeWeights.json`. An independent checkout can be made with `git worktree add --detach ../gambit-trial v4.9.1`. Run the following in that checkout after installing dependencies.

```sh
bash tools/trial491.sh runs/trial491 2
```

The directory must be new. The final number is the concurrent game count. Use 1 to reduce CPU demand. No external account, tablebase or dataset download is required during the run. Keep the terminal open. For this experiment the opponent uses its own randomness, so your scores may differ.

1. Freeze the compact network and play 250 opening pairs against Stockfish 19 Lite set to 1400.
2. Fit three passes on the archived teacher positions and run 128 seeded self-play rounds. No game from the match enters fitting.
3. Replay the same fixtures with the candidate. Inspect `runs/trial491/report/results.json`, both PGNs and `fit.json`.
4. A positive lower confidence bound and non-worsening validation loss and value error trigger a second 500 games per arm across five settings. The candidate must pass again and beat the incumbent at three or more settings. On success the command replaces the compact network. On rejection it keeps the incumbent. The command removes both temporary weights after a decision.
5. Run `npm test` and `npm run build` to use a promoted network. The 4.9.1 trial shown in the app is a fixed release record. Your own results stay in the chosen directory.

If interrupted, keep the same source, weights, parameters and fixture file. You can resume a match using `bash tools/league491.sh runs/trial491/frozen.json runs/trial491/before 2` or substitute `student.json` and `after` for the second arm. Follow the remaining commands in `tools/trial491.sh` with the same root and jobs variables. Never reuse partial games with a different model.

## 17. Verify the 4.9.3 interface

After building the app and installing Playwright and Chromium, run `python tools/check_season.py`. The test uses an isolated local profile, completes the tutorial and daily exercises, then checks both phone and desktop layouts in the paired review. Set `GAMBIT_CHROMIUM` to an installed Chromium executable if required. No additional runtime downloads or API keys are needed for the new features.
