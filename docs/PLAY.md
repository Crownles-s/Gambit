# Player’s guide

[Back to Gambit](../README.md) · [Setup](SETUP.md) · [Engine and evaluation](MODEL.md)

## Game controls

Press **P** to pause a local duel. This stops both clocks and cancels the current search and queued premoves. Resume starts a fresh search if it is Jonathan’s turn. Press **F** for a board-only view. Press **S** for settings. Press **F11** to switch between borderless and windowed play.

Use **Settings → Display** for menu size, motion, scenery and battery mode. **Board** includes high contrast and patterned markers. Complete one duel to unlock the Citadel pieces and ivory finish. **Jonathan** controls portraits, your crest and comments. **Audio** has separate sliders. Music and ambience start at zero. The speaker mutes every channel.

For a first game choose White and Gentle. For an immediate check of game review, choose **Analyze**, paste `1. f3 e5 2. g4 Qh4#` and choose **Analyze game**. Wait for all four half-moves, select **g4** and try **Retry move**. The puzzle starts before White’s mistake.

## Premoves against Jonathan

Enable **Premoves** in the duel setup. While Jonathan thinks, click a piece and destination or drag and drop it. The red squares show your planned position. The move list and saved game contain only completed moves.

- Queue up to ten moves using the projected pieces. You can plan a capture on an empty square or a recapture on a square a friendly piece occupies now.
- Right-click the board, press **Escape** or tap the red queue strip to clear the entire plan.
- Each reply triggers one legality check. The first illegal move clears the rest. A premoved pawn promotes to a queen. For underpromotion, wait for your turn.
- A successful timed premove uses 0.1 seconds before the clock increment. Leaving the board clears the queue. Premoves only apply to Jonathan duels.

## Study room

Choose **Study room** on the home screen. **Progress** combines your duel results and coaching themes with shared training statistics. Review accuracy is 100 minus the mean loss of winning chances in percentage points, excluding forced moves. Reference agreement measures training performance. Arena Elo estimates come from finished Stockfish benchmarks.

Use **Games** to search, bookmark, group and review games or import and export a single PGN. **Openings** shows the next moves in personal duels. **Analysis** accepts a FEN or an edited board. Choose a piece to place, switch to legal moves and analyse the position with either release.

During a duel, Backspace removes the last premove. Escape clears the queue.

## Review and practice

Choose **Analyze**, select a reviewed move and press **Explore**. Play moves on the study board or select the played or best continuation. Choose **Back** to try another move at the same point. The branches remain available until you close the study. **Start** returns to the first position. Your original game stays intact.

**Threats** marks squares controlled by the opponent in gold and your attacked pieces in red. The colors indicate attacks, including defended squares. **Evaluate** asks Stockfish 19 Lite for a 12,000-node suggestion only when requested. Values use White’s perspective. Return to the branching point to see the scores of evaluated replies.

**Kingdom → The Observatory** plots your rolling score over up to ten duels at a time for the most recent 50. A draw counts as half a point. Opening families appear after three games, with the lowest-scoring families first. Results depend on your opponent settings. Reviews save eligible mistakes as practice puzzles. Repeated puzzle themes trigger a reminder in the review.

## Choosing Jonathan’s MCTS model

Open **Train → Neural self-play → Jonathan engine**. Select **8.0** (default), **8.5** or your saved local training. Model manager exports the selection, imports a compatible model, names local training and compares checkpoints on 96 reference positions.

An existing local model stays available after updating. If you start a training game from a bundled network with local training already present, confirm replacement only if you want the next completed game to take its place. Use **Kingdom → The vault** first to keep a copy. The comparison shown under Train comes from the [release matches](v45/README.md) and stays fixed while you play.

## Practice and search in 3.4

Choose **Openings → Mate in one**. Find any checkmate for the side shown. **Show move** points to Stockfish’s solution. **Next puzzle** cycles through 22 positions. For perfect endgame practice choose **Openings → Endgames → Bishops**.

Expand **Jonathan’s search** in a duel to see the main worker’s completed search depth, line, evaluation and candidate moves. The played move includes the other workers’ votes. In Settings, adjust simulation budget, untimed search time, cache entries and worker limits. WebGPU is optional and falls back to CPU.

## New in 3.0

### Timed duels and Adaptive play

Choose **Begin the duel → Chess clock**. The first number is minutes per side and the second is seconds added after each legal move. Choose Bullet 1+0, Blitz 3+0, 3+2 or 5+3, or Rapid 10+0, 15+10 or 30+0. The clock starts with the side to move after any automatic opening. Flipping the board keeps each clock with its owner.

- **Home** pauses the game. Choose **Resume game** to continue. Tab switching, hints, analysis, promotion and engine loading consume the active side’s time. Returning after a reload accounts for time since the last save. Use Home before leaving. Deep reduces its thinking budget in timed games.
- A player out of time loses unless the opponent lacks mating material under Gambit’s material check. The archive and PGN include the time control and flag result. Timed games have no Undo. Clocks apply to duels against Jonathan. Friends and Arena keep their existing time rules.
- **Adaptive** uses your previous replies and your tendency to check and capture. Finish a duel with at least one human move first. **Kingdom → The vault → Forget my playing style** clears the active player’s tendencies while preserving games. No coaching reports are generated.
- **MCTS** uses a compact policy and value network to guide a tree search. **Train → Neural self-play → Train one game** runs a game on this device. You can stop early and discard it. A saved update is shared across players. **Delete local model** clears your browser’s MCTS adjustments and returns to the default network. Back up first.

### Opening practice and endgames

1. Open **Openings**, choose **Practice as** White or Black and select **+ Save line** beside a variation. Pick a line that includes a move for your color.
2. Open **Repertoire → Practice next due line**. Play your moves on the board. The other side replies automatically. You can also select any saved line for an extra review.
3. Correct unaided reviews schedule the next attempt in 1, 3, 7, 14, 30 then 60 days. A different legal move or **Show move** resets the interval to ten minutes when you finish the line. Repeating a clean line early preserves its due date.
4. Open **Openings → Endgames** for the pawn, queen, rook or bishop pair example. For pawn endings the counter measures plies to the next winning pawn move. After promotion it counts down to mate. Alternatively paste a legal six-field FEN such as `7k/8/4K3/8/1R6/8/8/8 w - - 0 1` and choose **Load FEN**. Play either color or press **Play best move** repeatedly. One ply is one side’s move.

### Measure Jonathan

Open **Arena** and select Jonathan’s mode, including **Neural only** or **MCTS**. Under **Series** select **Benchmark · 20 games** or **100 games**, then choose a native Stockfish preset from 1320 to 3190. Press **Start match**. Keep the tab open. Learning is disabled. Opening pairs play with colors reversed. A 200-ply cap excludes the entire affected pair from the estimate. Interim scores are provisional. Wait for the final 95% interval and use **Strength & training → Save series PGN** before starting another series. Try to find an opponent near a 50% score. An open bound means the sample could not establish that limit. [Interpretation](MODEL.md#paired-elo-benchmark)

## Play and review

1. Select **Begin the duel**, pick a color and choose **Gentle** for neural play, **Classic** for engine checks or **Deep** for Stockfish 19. **Elo** offers adjustable strength from approximately 400 through Max. Click a piece and its destination, or drag it.
2. To practice a line, choose **Openings**, search by name, moves or ECO code and select **Play from here → Auto-play opening**. You take the next turn.
3. Select **Analyze** during your turn or **Analyze game** after the duel. To review a different game, use **Analyze** on the home screen and paste or load one PGN.
4. Select a move in the table or graph. Step with the arrows under the board or the left and right keys. **Show best** compares the engine line. **Deeper review** gives Stockfish more time. Elo ranges are estimates.
5. Use **PGN** to save your game. Leave the tab open after a duel while Jonathan reviews mistakes and saves corrections.

## Watch Jonathan against Stockfish

### Advanced Arena

Choose **Arena → Advanced Arena**. The default is 100 games against Stockfish 19 Lite at a target of 2000, with 2,000 ms per engine, 256 simulations per Jonathan worker and a Stockfish depth cap of 18. Time and simulation limits are ceilings. Worker startup and communication can add latency. A zero depth or node cap disables that cap. Playback delay is independent of search time.

- **Alternate** gives each side the same opening with colours reversed. Shuffled and ordered schedules reuse the catalogue after it runs out. With an odd game count, the last game counts on the scoreboard only. In single-colour runs each completed game counts, so colour advantage can skew the estimate.
- **Learning off** keeps the model fixed. An unfinished game at 200 half-moves excludes its pair. Elo uses the score fraction against the configured Stockfish level. All wins and all losses have no finite point estimate. The graph shows the trend and shaded uncertainty. Interim ranges are descriptive. The final 95% interval assumes independent samples, which repeated openings can violate.
- The evaluation bar uses White’s perspective. The line is the searching engine’s principal variation. Stockfish may choose a different move at limited strength. Jonathan shows the lead worker’s line and combines votes across workers. Nodes per second use wall time and count tactical nodes for Jonathan. The phase view averages Stockfish centipawn evaluations from Jonathan’s perspective and omits mate scores.
- **Learning on** enables coaching and disables ratings and automatic resume. To train Jonathan’s network, select the same version in Train and Arena. Choose the local model in both if you have an existing one.
- Reopening Arena resumes a frozen series with matching model weights from the last completed game. A partial game restarts. **Stop** clears the recovery point. Save the PGN before starting another series. Use **Settings → Storage** to remove results and saved series for the active player.

### Quick match

1. Open **Arena** from the home screen or **Train → Watch Jonathan vs Stockfish**. Set the two strengths independently. Try **Neural only** against Stockfish 800 to see the learned policy without engine assistance.
2. Choose one game, five, ten, **Until stopped** or **Climb to Max**. The climb starts at the selected Stockfish level and plays one game per remaining level. Jonathan alternates colors. **Varied lines** repeats each opening with reversed colors.
3. Leave learning checked to train during play. A separate Stockfish Lite search with the strength limit disabled supplies targets for Jonathan’s turns. Replay speed changes the wait between moves. Use **Training speed** to remove that wait.
4. **Pause** freezes the board after any pending calculation. **Stop** or closing the Arena ends the session. Position lessons save during play. Each game that reaches a result or the 200 half-move limit tests a candidate update. A paused database import blocks Forge updates to protect its checkpoint.
5. Review the last game or open **Strength & training → Save series PGN** before starting a new session. Check **Train → Database → Training history** to see how closely Jonathan’s predictions matched the teacher. **Export model** and **Back up** save neural adjustments and position lessons separately.

**Play against Jonathan at a target strength** through **Begin the duel → Elo**. His targets are approximate. Stockfish exposes 1320–3190 in this build. Lower Stockfish presets simulate more errors. Max disables the Elo limit within a fixed search budget. Results depend on the model, search settings and device.

## The Kingdom

From the home screen, open **Kingdom** to create or switch local players. Each player keeps their current duel, position lessons, puzzles, rank, board and the last 100 finished games. Switching players reloads the page. Pause training first. The underlying model and Forge database weights are shared in this browser.

- **The Observatory** tracks your last 15 duels against Jonathan. The **Gauntlet** advances when you win on Gentle, then Classic, then Deep.
- **The Armoury** unlocks boards at 20, 60 and 120 XP. Finish a bot duel for 5 XP, earn 15 more for winning, or solve a new puzzle without revealing the answer for 10.
- **The Archives** let you search by opening, moves, game mode or result. Select **Review** or save a PGN. Browser data can be cleared, so export games and weights you want to keep.

## Play a friend

Choose **Friends → Pass and play** to share a board offline. For private online games, run the repository on one Node.js server that both players can reach. After `npm ci` run the following commands.

```sh
npm run build
npm start
```

Open [the local server](http://127.0.0.1:4173/) to test in two separate browsers. Select **Friends → Host a room**. Your opponent opens the same server URL and enters your code to play Black. See [hosting and room limits](SETUP.md#private-rooms) to play from separate devices. The standalone HTML and GitHub Pages support shared-device play only.

## The Academy

Open **Academy** for puzzles from your mistakes and three practice positions. In a review, **Retry move** restores the position just before the selected move. A gold arrow shows the engine reply when available. **Show best** switches to the suggested continuation. The coach identifies tactical patterns on the suggested move. The phase figures are 100 minus average estimated quality loss, with the first ten moves or book positions classed as opening and low-material positions as endgames. Imported games contribute puzzles for either color.

## The Forge · Train from your own database

1. Open **Train → Database → Choose databases**. Select one or more standard chess files in PGN, TXT with PGN moves, PGN.GZ or PGN.ZST format. Compressed files can stay compressed.
2. Select **Train from games**. Check the learned and skipped counts. Keep the dialog open. You can keep playing after you finish or pause training.
3. Wait for **Complete** and **on this device**. Try **Gentle** to see the updated move preferences. **Classic** can override them after an engine check. **Deep** remains independent.

There is no preset database byte or game limit. The browser reads chunks and checks each main line for legal moves. It samples one move from the winning side, or either side for draws and unfinished games. It skips invalid games and unsupported variants. Very large archives can take hours. Available memory, decompression requirements, time and browser storage still matter.

### Choose a teacher

**Moves played** imitates a sampled human move. Pick **Stockfish** to replace that move with the engine’s preferred legal move from the same position. Start with 2,500 nodes for speed or 16,000 for a longer search. This updates the local neural move weights.

**Check Forge policy** measures first choices and policy loss on 96 reference positions before and after applying your training.

### Read the dashboard

**Games** counts valid games in the current or latest run. **Accuracy** measures how often Jonathan ranked the sampled move first before learning it. **Loss** measures how little probability he assigned to that move. Lower is better. Neither measures Elo. The two lines show cumulative results over games. **Training history** keeps the last 20 runs on this browser.

### Pause, resume and move a model

- Choose **Pause training** and wait for **Paused** and **on this device**. Closing the dialog also requests a pause. Progress is saved locally during training. **Session only** means reloading will lose changes.
- After a reload, reselect the original files in the same order. Gambit checks filenames, sizes and modification times. Choose **Resume training**. The trainer skips completed files and rescans the current archive to the saved game without learning it twice. An abrupt exit may lose work since the last checkpoint.
- **Finish with saved moves** ends a paused run early. Starting the same file as a new run trains on it again.
- **Export model** saves the learned database weights as `Jonathan-Forge.json`. Use **Import model** on another device with the same Gambit model. This replaces local database weights. Training history, resume position, raw games, self-play lessons and the base neural network stay separate.
- **Restore previous model** swaps back to the weights from before the last run or import. **Reset database training** deletes the local database model, its backup and history. Export first if you want a copy.

## Other ways to train

- **Self-play** under **Train** uses Stockfish Lite. Pick a starting position and one, five or twenty games, or **Until stopped**. **Back up** and **Restore** cover up to 2,048 position lessons from self-play and game reviews. Database adjustments are stored separately.
- **Full neural training** updates the underlying model. Follow the [Python setup](SETUP.md#6-optional-python-and-notebook-setup) and [automatic training guide](SETUP.md#9-automatic-neural-training). Run `Train-Jonathan.cmd` on Windows or `python -m chess_ml_baseline.auto` from the project environment. Add `--cap 0` for every eligible training game in the month. Reserve disk space for archives, the temporary index and training batches.

A passing candidate rebuilds `dist/Gambit.html`. The bundled model learned from 21,639 rated Lichess games across two runs alongside earlier historical training and self-play. [Results and limitations](MODEL.md)

## What to back up

**Kingdom → The vault → Back up all** saves a private JSON file of all local players, ranks, puzzles, archives, saved duels, clocks, styles, repertoire schedules, lesson queues, browser preferences, shared MCTS adjustments and Forge data including its previous weights, history and paused checkpoint. Stop other training, return Home and close duplicate tabs first. Keep the JSON private. It can contain player names, moves and training filenames.

To move devices, open Gambit 3 on the destination, back up its existing players, then select **Kingdom → The vault → Restore all**. Pick your file, check the player count and confirm replacement. The page reloads. Check the profiles and **Train → Database**. For a paused run, select the original files in order. The backup excludes raw input databases, Python files, active room seats and unsaved Arena sessions. Export series PGNs separately. The vault requires working site storage and IndexedDB.

For selective transfers, use the individual exports below.

| What to keep | How to save | How to recover |
|---|---|---|
| Games | Use **PGN**, **Kingdom → The Archives → PGN** or **Arena → Strength & training → Save series PGN** | Load one game in **Analyze**. Extract one PGN first for a multi-game series. |
| Up to 2,048 position lessons for one profile | **Train → Self-play → Back up** | **Restore** checks each move and merges valid lessons. |
| Shared browser model adjustments | Finish the active run, then **Train → Database → Export model** | **Import model** replaces the shared adjustments. Use **Restore previous model** to swap back. |
| Python training checkpoint | Keep the `.pt` file, metrics and corpus manifest together | Use the checkpoint with the Python CLI or export a compatible browser binary. |

Individual exports omit ranks, saved puzzles and profile records. Use the vault to transfer those together. Export before clearing site data or moving the HTML file. Local files, different browsers, different ports and hosted URLs can have separate storage.

## Desktop and Lichess

See the [desktop installation, BOT connection and build guide](DESKTOP.md).

## Tactical search and continuous self-play

1. Open **Train → Neural self-play → Jonathan engine**. Select **8.0** (default), **8.5** or your saved local training. Model manager exports the selection, imports a compatible model, names local training and compares checkpoints on 96 reference positions.
2. To play, close the training panel and choose **Begin the duel → MCTS**. A selected local model stays active until you switch again.
3. To train instead, select one, five or twenty games, or choose continuous training. Start training and keep the panel open. One worker plays both colors. Each finished game records a decision. Only a candidate that passes the checks replaces the active model. Turn on Autopilot for Stockfish teaching and phase-specific practice. The 160-ply cap allows a policy update without a result target. Choose **Pause training** to hold the current game in memory. **Stop** or closing the Forge discards the unfinished game. Use **Continue** to play the remainder of a series after a reload.
4. **Undo last training session** restores the previous local checkpoint. If this was the first session, it restores a copy of the selected starting network. For long-term backups export the Vault before training.

Self-play tunes the compact network locally. The packaged spatial network and opening data remain fixed. For a reproducible Stockfish training run, see the setup guide.

## Turning points and the Academy

Open **Turning points** after a review. Pick White, Black or both. The top three missed chances are ranked by estimated quality loss. Select a move to visit it or practise every qualifying position in order. Book moves, forced moves and losses below three quality points are omitted. A tip describes what to look for on the board.

Only your own reviewed duel mistakes automatically enter your profile’s puzzle collection. Imported games can be practised in the review. Clean solves schedule another attempt in 1, 3, 7, 14 or 30 days. Using a hint, revealing the answer or playing a wrong legal move sets a ten-minute retry and earns no new solve credit on that attempt. A saved position earns solve credit only once.

## Kingdom → The Scout’s Ledger

Filter your last 10 or 30 duels or all duels in the current archive by color. The archive holds up to 100 games across modes. Friendly games, Lichess matches and imported PGNs are excluded from duel statistics. The lifetime counters above the Ledger can be higher.

- Score awards one point per win and half per draw. A change in percentage points appears when two full windows of matching games are available. The streak is the longest run of wins within the selected window.
- The opening record highlights up to five lowest-scoring families with at least three duels each. The name before the first colon groups variations.
- Move quality uses 100 minus mean Stockfish quality loss over the player’s unforced, non-book decisions. Named traps still count if the loss reaches three points. The ending begins at 14 or fewer points of combined non-pawn material, excluding kings. Other positions through move ten count as the opening.
- New completed automatic reviews contribute phase scores and the three most frequent missed themes. Older games still count toward results. Leave Gambit open for Stockfish to finish, or reopen the same profile to resume pending reviews.
- **Train** beside a theme opens its saved positions. The Academy section covers the profile’s full personal puzzle collection of up to 80 positions regardless of the duel filters. A puzzle counts as mastered after three consecutive clean attempts. A miss or hint resets that streak. The Vault backs up the collection and its schedule.

## Opening workshop

Open **Openings → Prepare a line** to start from the initial position or choose **Prepare** beside a catalogue entry. Move either side on the board or choose a continuation. The heading identifies the current position or the last named opening, including transpositions. Continuations count catalogue lines that follow this exact move order. Points come from your archived duels and give half credit for a draw. Neither figure is a population win rate.

Choose **Train White** or **Train Black** to orient the board and save a rehearsal for that side. The line must include a move by that side. Find saved lines in Repertoire. **Play from here** gives you the side to move, independent of your rehearsal color. Use Undo if the line ends in mate or a draw.

## Syzygy study

Open **Openings → Endgames**. The original queen, rook, pawn and bishop-pair studies stay offline. For a more complex ending, select **Rook and pawn** or paste a FEN, then choose **Load FEN**. Use up to seven pieces including the kings, without castling rights.

When local lookup fails and online fallback is enabled, **Check Syzygy** sends the loaded FEN to the Lichess tablebase service without your account token. Results and move labels use the current mover’s perspective. Choose a listed move or **Play best move**, then check again for the new position. Use **Undo** to explore another line. Repeated lookups use an in-memory cache. The board remains playable when offline.

DTZ counts half-moves to a pawn move, capture or mate under tablebase play. It can be rounded. DTM counts half-moves to mate when available. A cursed win or blessed loss can become a draw under the fifty-move rule. A FEN does not include repetition history. For analysis only, never use outside assistance in a live human game.

## Keyboard controls in 4.9

Tab to the board in the Workshop, Academy, endgame study, repertoire drill, variation explorer or friend game. Arrow keys follow the displayed orientation. Enter or Space selects the piece and destination. The board is a single Tab stop, so Tab again to reach the controls. Legal targets and the selected square are announced through the square labels and pressed state. Use **Show more openings** below the opening catalogue for keyboard pagination.

## Jonathan’s endgame lookup

Choose an untimed duel in MCTS, Deep or Adaptive mode. Tick **Allow online Syzygy fallback this duel** before starting. Local endings take priority. When there are at most seven pieces and no castling rights, the optional lookup sends the position FEN to the Lichess tablebase service. A timeout after 1.5 seconds, an unavailable service or an invalid reply returns control to local search. Changing games cancels pending requests. The choice resets on a new setup or app reload. It never applies to Lichess games, timed games or strength trials.

In **Train → Neural self-play**, expand **How strong is Jonathan?** for an estimate on the test opponent’s scale. The two measured search budgets have separate results. Elo mode uses approximate targets and has its own move policy.

## The Armoury and first lesson

On your first visit choose **Learn the first three moves**. Replay it any time from **Guide**. Use the mouse or Tab into the practice board, move with arrow keys and select with Space or Enter. The lesson plays Black’s replies and never affects your rating or archive.

Choose **Kingdom → The Armoury** for the Fjord and Heather boards, piece finishes and optional music. Music pauses in background tabs. The header speaker mutes all three audio channels. Music starts only when requested. The browser’s reduced-motion preference disables travel and victory effects.

## Today’s lesson

Open **Academy → Today’s lesson**. Each local player gets up to five positions. The Academy first selects overdue reviews, then favors new puzzles matching frequent misses in the last 20 duels. When available, starter puzzles fill a short lesson to three. The plan stays fixed through the local calendar day. Resume from the same button after a reload. Solve each position to advance. Free practice remains available.

A first-try solution schedules a saved puzzle after 1, 3, 7, 14 and then 30 days. A wrong legal move, hint or reveal sends it back to the first box with a ten-minute delay. Daily credit records assistance across reloads. Built-in demonstrations do not enter the personal review queue. Leave Gambit open for automatic review after a duel. Your significant non-book mistakes become personal puzzles. Imported PGNs can be studied without changing the daily queue.

## Read your results

In **Kingdom → The Scout’s Ledger**, choose a window and color. The graph orders those archived duels from oldest to newest. Drag the slider or use arrow keys to inspect a result. Each dot covers up to ten games ending at that duel. A win scores one point and a draw scores half. Openings are grouped by family, with separate cells for each color. Fewer than three games stay unshaded. Select a family to search the archive. Gambit retains up to 100 games per player.

## Compare two continuations

In a completed review, select a move and choose **Compare lines**. The left board follows the played move or an alternate engine line if the player already found the best move. The right board follows Stockfish’s choice. Use Previous, Next, arrow keys or select a move under either board. A shorter line stops at its last position. If there is no second line, the button stays disabled. Select **Explore** for free-form analysis.

## Train and verify inside Gambit 5.0.0

**Train → Coach Jonathan · 5 games** starts a varied, color-alternating MCTS series at 1400. For a custom series use **Arena**. You can watch at normal speed, accelerate, pause or stop. During play, a second unrestricted Stockfish Lite search checks Jonathan’s actual move. Significant corrections are retained separately from neural weights. When a corrected position returns in a non-benchmark MCTS game, Jonathan can recall it. Mate in one and local solved endings take priority.

The **Coach’s ledger** shows the latest 20 coached games for this player. The first number in each percentage pair is the model’s average probability of the teacher move before fitting. The second is the candidate’s probability after fitting. First choices count positions where that move ranked first. No gain is guaranteed. A rejected candidate is discarded, so the second number can describe an update that is no longer active.

- **Forge replay** scores the same distinct positions before and after a batch. This tests recall. Forge weights are shared locally. If database training is paused, finish or discard that job to resume Forge updates.
- **MCTS check** is available with MCTS selected, at least ten distinct non-forced positions and an available local model slot. It sets aside every fifth eligible position. The remaining positions train the compact policy with the coach’s choices. A new local network becomes active only when it improves probability and cross-entropy on the reserved positions without losing first choices. This is a small in-game check, not a strength guarantee. Select **My local training** to keep developing your saved network.
- **Position corrections** survive stopping mid-game. Neural updates run only at game end or the 200-ply limit. One previous copy of each trained model supports undo. The ledger is a local activity history, not a model backup. Use the Vault before changing devices.
- **Benchmark** locks learning, excludes position memory and alternates colors over distinct opening pairs. Use the same strengths and game count before and after training. Repeated games can differ because the limited-strength opponent is randomized. Scores at simulated low levels do not give a reliable Elo estimate.

## Offline Syzygy

Open **Openings → Endgames → Check Syzygy**. The Windows desktop app installs all three- and four-piece files automatically, counting both kings. No account or download is required. Standard chess only, without castling rights.

Under **Offline collection**, choose **Download / resume five pieces** only if wanted. Allow 1 GB free. Stop finishes the current file. Resume skips completed files. After a restart, use the same button to check for missing files. To reclaim space, close Gambit and remove only the five folder under %APPDATA%\GambitChess\Syzygy.

For six or seven pieces, put trusted .rtbw and .rtbz pairs and required smaller endings together in one local folder, enter its full path and choose **Apply folder**. Subfolders are not scanned. Clear the field and apply to disconnect. Incomplete sets may produce no result. Online fallback sends the FEN to Lichess only when enabled. Without a result Jonathan continues normal search.


## Study and recovery in Gambit 7

Choose **Study room → Analysis**. Load a FEN or arrange the pieces, then select **Play from here** and choose a side. The initial position is included in the saved duel and PGN. **Saved positions** keeps 40 notes per player. Saving the same position again replaces its note.

The mistake map groups reviewed turning points by the square you moved to. Select a square to revisit the latest example. Reviews created before 7.0 can lack destination data. Use the arrow keys, Home or End on the review graph to step through the moves.

**Settings → Display** can hide hints, evaluation, portraits and the move list independently. Press F for a board-only view. For display problems, use **Safe mode** in Settings or press F8 on the home screen. This temporarily starts with reduced motion, a single CPU worker and GPU acceleration disabled. Return to the home screen to restore your saved display settings.

**Arena → Benchmark history** compares two completed advanced runs. Different budgets and openings can change the results. The search monitor reports elapsed time and tactical nodes per second, including worker overhead. Frozen Arena benchmarks use the CPU. In duels, 8.5 can accelerate batches on WebGPU when enabled and the budget permits. It checks the initial batch against CPU inference and falls back if the result differs too much or the GPU is slow.
