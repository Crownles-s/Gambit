# Set up Gambit

## 1. Choose how you want to play

**Open the portable edition.** Download `Gambit.html` and open it in a modern browser. On a phone, the hosted site is the easiest option because some file viewers disable scripts. A browser can limit saved games for local files. Export a PGN to keep a permanent game record.

**Run the repository.** Extract the ZIP to a writable folder. In VS Code choose File → Open Folder and open the folder containing `package.json`. The web app includes its model, opening catalogue, pieces, fonts and sounds. It needs Node.js for development. Python is optional for training and desktop UCI play.

Install [Node.js 24](https://nodejs.org/), [Git](https://git-scm.com/downloads) and, for the upload commands below, [GitHub CLI](https://cli.github.com/). Reopen the terminal after installing. In Windows PowerShell, macOS Terminal or Linux, check the tools and launch the site.

```sh
node --version
npm --version
git --version
npm ci
npm run dev
```

Open the URL printed next to Local. Stop the server with Ctrl+C. If Windows blocks the PowerShell npm script, use `npm.cmd ci` and `npm.cmd run dev`. Use the exact port printed by Vite when another app already occupies port 5173.

## 2. Start a game or practice a line

- Pick a side and difficulty. If you choose Black, Jonathan moves first. White and Black refer to the cream and dark brown armies.
- Choose **Openings**. Search for a name like Najdorf, a code like B90, or a numbered line like `1. e4 c5`. Press **Play from here**, check the side shown in setup, choose difficulty and confirm **Auto-play opening**. The final position appears with your army facing you. Undo stops at that position. For Fool’s Mate and Sea-Cadet Mate, play the final mating move yourself.
- Tap or drag a piece. On a keyboard, Tab into the board, use arrows to navigate, Enter to select and Escape to clear. Move the king two squares to castle. Choose a piece in the promotion dialogue.
- The opening label updates by position. **Last opening** means the current board has left the recorded lines. Click the label to explore the family. PGN includes the played line and ECO information when available.
- Return home to pause. Resume restores the latest game saved on that browser and origin. Starting a new game replaces it. Threefold repetition and the fifty-move rule end games automatically. The bot has a move budget and players have no clock.

### Give Jonathan more time

**Deep** is the default for new players. Adaptive spends three seconds and searches for seven more when the leading move changes at least twice from depth nine onward. Fixed budgets run from 1 to 60 seconds. The first Deep move may take longer while the full engine loads. On slower or memory-limited devices use the included portable edition or switch to Classic. Stop an active search with Undo where available or return home.

The site downloads the selected engine from its own host. The engine works on your CPU. The local Vite server sets the isolation headers needed for multiple threads. Ordinary static hosting uses one thread unless the host supplies both `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` in a secure context. Serve `.wasm` as `application/wasm`. The build stages the full threaded, full single-threaded and Lite engines from npm. Allow about 200 MB for the deployed files. Never commit `node_modules` or `public/stockfish`.

### Teach a position

1. Play a line or start with **Openings**. Wait for Jonathan to finish moving.
2. Choose **Train → Current game → Start self-play**. You can also pick a random opening or the starting position.
3. Set **Auto-train** to one game, 5 games, 20 games or **Until stopped**. Each session runs for up to 100 half-moves per game. After the first game Jonathan selects fresh openings. This mode teaches the local move memory. Keep the tab and training dialog open.
4. Watch the saved position count and the latest move. Close or stop at any time. The original game stays intact. Deep also saves its own analyzed replies during normal play.
5. Use **Classic** to check learned moves against tactical search, **Gentle** to try the adapted network or **Deep** for fresh analysis. To reset the local examples, choose **Train → Clear learned moves → Confirm clear**.

The browser stores up to 2,048 examples for this site and browser profile. Clearing site data, changing ports or renaming a local HTML file may lose access. If storage is blocked, learning lasts for the session. Use one training tab at a time. Games and lessons are never sent to a training server.

Choose **Train → Back up** to download `Jonathan-lessons.json`. On a new device or after upgrading the HTML file, use **Train → Restore**. The app validates the backup and merges it using the same depth rules as local training. A backup contains position records only. Export games separately with PGN.

### Arena strength and teaching

The [Arena guide](../README.md#watch-jonathan-against-stockfish) covers playback, series and saving. Both Stockfish 19 WASM builds in the repository advertise a UCI Elo range of 1320–3190. At 400–1200, Gambit starts from the lowest native setting and sometimes picks another legal move. Jonathan’s lower levels sample his policy with increasing randomness. Higher levels use the learned move or an engine-assisted choice, with assistance increasing up the ladder. Max searches up to 125,000 nodes per turn with the strength limit disabled. The hosted app attempts the full build for Max or a climb and can fall back to Lite. No preset is a certified rating.

The teacher uses a separate Lite instance with a 16,000-node budget. When Jonathan differs, it checks his move with an 11,000-node search. A materially worse choice or missed forced mate can produce a correction. Only a new or improved correction counts. Training updates local neural adjustments using the teacher’s choice, including positions where Jonathan already agreed. Weak opponent moves are never teacher targets. The packaged base network remains unchanged. Stopping mid-game preserves saved position lessons and the last completed game’s weights. The paired **Test against original** under Database is separate from Arena matches.

### Train from local databases

Open **Train → Database**. Select any number of PGN files or PGN text files, including gzip and Zstandard archives. Select **Train from games**. Keep the window open. The browser can process files larger than RAM by reading one chunk at a time. Decompression windows still need memory. See the [usage guide](../README.md#the-forge--train-from-your-own-database) for checkpoints and storage. The 600 half-move analysis limit applies only to the single-game review tool. Database imports skip individual games with more than 16,384 half-moves to bound memory for malformed records. For reliable separation, include a result such as `*` after each game. Use standard chess and PGN headers for custom FENs.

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

The Node service runs one in-memory room list. Build the app with `npm run build`, then run `npm start`. The default address is `127.0.0.1:4173`. For two computers on a trusted home network, run this in PowerShell on the host after building.

```powershell
$env:HOST = "0.0.0.0"
$env:PORT = "4173"
npm start
```

For macOS or Linux use `HOST=0.0.0.0 PORT=4173 npm start`. Both players should browse to the same host address, for example `http://192.168.1.20:4173/` if that is the host computer’s LAN address. Choose **Friends**, share the host’s room code privately and have the second player join. To test on one computer use two browser profiles. Only the first guest can take Black. Closing the Friends dialog pauses polling. Reopen it to catch up. After a reload, use **Rejoin** in the same tab.

For remote play, use one persistent Node process with HTTPS at the hosting service or reverse proxy. Route both the web app and `/api/room` to that process. Configure the host binding and port for your provider. Run only the built app for hosted games. Rooms are intended for private games with friends. There is no account service or abuse protection for a public lobby. Moves go to the host for legal validation. The room store is limited to 256 tables. Rooms expire two hours after the last move or join, or when the process stops. Finished games are archived locally for clients that receive the result. A static host has no room server.

## 3. Verify and build

```sh
npm test
npm run build
npm run preview
```

The production site is in `dist/`. Serve that directory over HTTP. To make a double-clickable edition, run `npm run portable` and open `dist/Gambit.html`. A subsequent build clears the output folder, so copy the HTML elsewhere before rebuilding.

For games against a simple capture-first opponent and a small puzzle check, run `npm run benchmark`. It creates a dated run under `runs/` with PGN and a JSON report. To specify an unused folder and difficulty, use `npm run benchmark -- runs/my-match classic`. A star result means the game reached the move cap.

For an optional browser test after `npm run portable`, install Playwright in a Python environment. The last two commands assume `npm start` running on port 4173 in a second terminal.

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
```

## 4. Upload the one repository

The source archive includes a committed Git repository on `main`. Open its root folder, including the hidden `.git` directory. The following commands check the working tree and create a new private repository owned by the account you sign into.

```sh
git status
git log -1 --oneline
git remote -v
gh auth login
gh auth status
gh repo create Gambit --private --source=. --remote=origin --push
```

Choose a different unused name if necessary. To share the source publicly, choose `--public` in place of `--private`. If your extraction utility discarded the hidden directory, first run `git init -b main`, `git add .` and `git commit -m "Release Gambit"`. If Git asks for your identity, configure your author name and verified email in this repository.

For an existing empty GitHub repository, substitute your repository URL below and skip the create command.

```sh
git remote add origin https://github.com/YOUR-USERNAME/Gambit.git
git push -u origin main
```

If a remote is already configured, inspect it with `git remote -v` before pushing. All Python packages and the web frontend share this root. Keep your private PGNs under the ignored `data/` folder and training outputs under `runs/`.

## 5. Publish on GitHub Pages

1. In the repository’s Settings → Pages → Build and deployment, set Source to **GitHub Actions**. Availability for private repositories depends on the account plan. Review the intended site visibility before deploying.
2. Open Actions → **Test and publish** → Run workflow. Select `main`. The workflow tests, builds and publishes the static site on a manual run. Pushes and pull requests run the web checks without publishing.
3. Open the deployment URL from the completed workflow. Test a fresh game, the B90 opening and PGN export. The app uses relative asset paths so a project subdirectory works.
4. After future changes, commit and push, then run the workflow again to publish. The same `dist/` folder from `npm run build` also works on a static host with JavaScript, binary and JSON files enabled.

[GitHub Pages publishing settings](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## 6. Optional Python and notebook setup

Use Python 3.11 or 3.12. From the repository root in Windows PowerShell, run the following commands.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install "torch>=2.6,<3" --index-url https://download.pytorch.org/whl/cpu
.\.venv\Scripts\python.exe -m pip install -e ".[notebook]"
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

On Linux or macOS, use `python3 -m venv .venv` and replace the Windows interpreter with `.venv/bin/python`. On macOS, install the notebook extra from the default package index, which also resolves PyTorch.

In VS Code install the Python and Jupyter extensions. Open [Train.ipynb](../Train.ipynb), select the project virtual environment as kernel, and choose Run All. The notebook creates a small demonstration run from 20 illustrative opening lines. To train with a larger export, set `dataset_override` to a Path to the export folder. The website ships with the spatial model described in [MODEL.md](MODEL.md).

The commands below use `python` for the project interpreter. In PowerShell, replace it with `.\.venv\Scripts\python.exe` if the environment is inactive.

```sh
python -m chess_position_inspector --demo
python -m chess_dataset_builder --input data/games.pgn.zst --output runs/dataset --format both --max-games 1000
python -m chess_ml_baseline train --dataset runs/dataset --output runs/trained --epochs 6 --batch-size 128
python -m chess_ml_baseline uci --checkpoint runs/trained/policy.pt
```

Use a new output directory for each run. Both train and validation splits must contain NPZ shards. Convert older PGNs to UTF-8 first. To try the shipped weights directly, point the UCI command at `models/jonathan.pt`. Enter `uci`, `isready`, `position startpos`, then `go movetime 500` on separate lines. Wait for `bestmove`, then enter `quit`. The Python UCI plugin selects legal moves directly using the network. Search and playing levels are implemented by the website.

To replace the deployed model, copy the trained checkpoint to `models/jonathan.pt`, run `python -m chess_ml_baseline.export models/jonathan.pt`, then run `python tools/reference.py` to refresh the PyTorch parity fixtures. Test, rebuild, and commit the checkpoint, browser binary, updated fixtures and run metadata together.

## 7. Train the historical model with self-play

This optional workflow uses the older model in `models/historical.pt`. For the shipped spatial architecture use section 8. To transfer a newly refined historical checkpoint, pass it as `--base` in section 8.

After npm and Python setup, run the following from the repository root. These commands create new data under `runs/`. They leave the installed weights untouched.

```sh
python -m chess_ml_baseline.selfplay --seed 83 --games 48 --nodes 1500 --plies 100
python -m chess_ml_baseline.refine --replay runs/dataset --output runs/candidate
```

Use your own historical dataset from section 6 for replay. Omit `--replay runs/dataset` to train solely on self-play and skip the historical accuracy check. Pass `--engine "path/to/stockfish"` to the first command for a native UCI engine. Larger node budgets take longer. For another run choose a new JSONL file using `--output` on selfplay and `--games` on refine. Pick a fresh refinement directory too.

Inspect `runs/candidate/metrics.json`. An eligible epoch must improve validation loss, maintain initial validation top-1 accuracy and allow at most a 0.2 percentage point drop on historical validation when available. If no epoch passes, the trainer selects epoch zero and writes no candidate. Compare the untouched test results and play test matches before promoting `runs/candidate/candidate.pt` via section 6. Use fresh openings for future evaluations. The included run and reproduction commands are in [MODEL.md](MODEL.md).

## 8. Train on Lichess games

Use the Python setup in section 6 and run commands from the repository root. The web app already ships with trained weights. Download only if you want to repeat training. Place these standard-rated CC0 exports under `data/` with the indicated names.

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

Each round downloads two consecutive CC0 standard rated months into `data/`. It starts with August and September 2013 and remembers the next pair in `models/auto.json`. The first month supplies training games. The second supplies separate validation and test games. The default filters retain both players rated at least 1,800, cap training at 6,500 eligible games and run four epochs using three workers. Use `--cap 0` to lift the monthly training game cap. Use `--rounds 3` to continue unattended for three rounds or reduce load with `--workers 2 --cap 1500`. Each round requires disk space for two complete archives and intermediate tensors. Newer archives can be much larger. Run one trainer at a time.

The candidate must beat the installed model on test loss and top-1 accuracy, while matching or improving top-5 accuracy. The best validation epoch is checked on at least 1,000 test positions. A rejected model remains in `runs/auto`. A passing model replaces the local weights and browser fixtures, runs the JavaScript tests and builds `dist/Gambit.html`. The trainer saves the prior model under the attempt’s `fit/previous` directory and restores the model files on a test or build failure. If the build failed, rebuild after resolving the error. Back up any custom changes before training. No changes are pushed to GitHub. The trainer exits after the requested rounds. Play the new file in `dist` and use **Train → Restore** for your saved lessons.

## Troubleshooting

| Symptom | Action |
|---|---|
| Board loads but Jonathan reports fallback search | Check the deployed `policy.bin` file, then reload. Rebuild if the binary has a different model version. |
| Opening catalogue unavailable | Reopen the library to retry and check that `openings.json` was deployed beside the HTML. |
| Browser blocks local module loading | Use the portable HTML or run the Vite preview server. |
| A worker fails | Use Retry. If a site policy blocks workers, allow the app’s local blob worker or try the portable edition. |
| Python import error | Select the installed virtual environment and run the editable installation from the directory containing `pyproject.toml`. |
