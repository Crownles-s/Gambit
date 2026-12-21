# Set up Velvet Gambit

## 1. Choose how you want to play

**Open the portable edition.** Download `Velvet_Gambit.html` and open it in a modern browser. On a phone, the hosted site is the easiest option because some file viewers disable scripts. A browser can limit saved games for local files. Export a PGN to keep a permanent game record.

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

- Pick a side and difficulty. If you choose Black, Vesper moves first. White and Black refer to the cream and dark brown armies.
- Choose **Openings**. Search for a name like Najdorf, a code like B90, or a numbered line like `1. e4 c5`. Press **Play from here**, check the side shown in setup, choose difficulty and confirm **Auto-play opening**. The final position appears with your army facing you. Undo stops at that position. For Fool’s Mate and Sea-Cadet Mate, play the final mating move yourself.
- Tap or drag a piece. On a keyboard, Tab into the board, use arrows to navigate, Enter to select and Escape to clear. Move the king two squares to castle. Choose a piece in the promotion dialogue.
- The opening label updates by position. **Last opening** means the current board has left the recorded lines. Click the label to explore the family. PGN includes the played line and ECO information when available.
- Return home to pause. Resume restores the latest game saved on that browser and origin. Starting a new game replaces it. Threefold repetition and the fifty-move rule end games automatically. The bot has a move budget and players have no clock.

## 3. Verify and build

```sh
npm test
npm run build
npm run preview
```

The production site is in `dist/`. Serve that directory over HTTP. To make a double-clickable edition, run `npm run portable` and open `dist/Velvet_Gambit.html`. A subsequent build clears the output folder, so copy the HTML elsewhere before rebuilding.

For games against a simple capture-first opponent and a small puzzle check, run `npm run benchmark`. It creates a dated run under `runs/` with PGN and a JSON report. To specify an unused folder and difficulty, use `npm run benchmark -- runs/my-match classic`. A star result means the game reached the move cap.

## 4. Upload the one repository

The source archive includes a committed Git repository on `main`. Open its root folder, including the hidden `.git` directory. The following commands check the working tree and create a new private repository owned by the account you sign into.

```sh
git status
git log -1 --oneline
git remote -v
gh auth login
gh auth status
gh repo create velvet-gambit --private --source=. --remote=origin --push
```

Choose a different unused name if necessary. To share the source publicly, choose `--public` in place of `--private`. If your extraction utility discarded the hidden directory, first run `git init -b main`, `git add .` and `git commit -m "Release Velvet Gambit"`. If Git asks for your identity, configure your author name and verified email in this repository.

For an existing empty GitHub repository, substitute your repository URL below and skip the create command.

```sh
git remote add origin https://github.com/YOUR-USERNAME/velvet-gambit.git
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

In VS Code install the Python and Jupyter extensions. Open [Train.ipynb](../Train.ipynb), select the project virtual environment as kernel, and choose Run All. The notebook creates a small demonstration run from 20 illustrative opening lines. To train with a larger export, set `dataset_override` to a Path to the export folder. The website ships with the separately trained historical model described in [MODEL.md](MODEL.md).

The commands below use `python` for the project interpreter. In PowerShell, replace it with `.\.venv\Scripts\python.exe` if the environment is inactive.

```sh
python -m chess_position_inspector --demo
python -m chess_dataset_builder --input data/games.pgn.zst --output runs/dataset --format both --max-games 1000
python -m chess_ml_baseline train --dataset runs/dataset --output runs/trained --epochs 6 --batch-size 128
python -m chess_ml_baseline uci --checkpoint runs/trained/policy.pt
```

Use a new output directory for each run. Both train and validation splits must contain NPZ shards. Convert older PGNs to UTF-8 first. To try the shipped weights directly, point the UCI command at `models/vesper.pt`. Enter `uci`, `isready`, `position startpos`, then `go movetime 500` on separate lines. Wait for `bestmove`, then enter `quit`. The Python UCI plugin selects legal moves directly using the network. Search and playing levels are implemented by the website.

To replace the deployed model, copy the trained checkpoint to `models/vesper.pt`, run `python -m chess_ml_baseline.export models/vesper.pt`, then run `python tools/reference.py` to refresh the PyTorch parity fixtures. Test, rebuild, and commit the checkpoint, browser binary, updated fixtures and run metadata together.

## Troubleshooting

| Symptom | Action |
|---|---|
| Board loads but Vesper reports fallback search | Check the deployed `policy.bin` file, then reload. Rebuild if the binary has a different model version. |
| Opening catalogue unavailable | Reopen the library to retry and check that `openings.json` was deployed beside the HTML. |
| Browser blocks local module loading | Use the portable HTML or run the Vite preview server. |
| A worker fails | Use Retry. If a site policy blocks workers, allow the app’s local blob worker or try the portable edition. |
| Python import error | Select the installed virtual environment and run the editable installation from the directory containing `pyproject.toml`. |
