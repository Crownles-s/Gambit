# Jonathan 3.4 • Stockfish distillation

Jonathan’s 3.1 baseline scored **157.5/500**. The 3.4 student scored **175.5/500**. The estimated difference was **+28.18 Elo** with a paired 95% interval from **-12.78 to +68.51**. The default MCTS checkpoint is **3.1**.

## Match record

Each cell shows points out of 100 for a single Stockfish 19 Lite UCI strength setting. Wins count as one and draws as half.

| Setting | 3.1 baseline | Initial student | Final student |
|---|---:|---:|---:|
| 1320 | 65 | 62 | 73.5 |
| 1400 | 51 | 56.5 | 56.5 |
| 1600 | 25 | 19.5 | 21.5 |
| 1800 | 11.5 | 13 | 16.5 |
| 2000 | 5 | 3.5 | 7.5 |
| Total | 157.5 | 154.5 | 175.5 |

The baseline recorded 137 wins, 41 draws and 322 losses. The final student recorded 150 wins, 51 draws and 299 losses.

[Baseline games](before.pgn) · [Initial games](first/challenger.pgn) · [Initial report](first/results.json) · [Final games](challenger.pgn) · [Final report](results.json) · [Selected model](champion.json)

## What changed

The default in 3.2 was the 3.1 network. We played a fresh baseline with that network. The first trained version scored 154.5 points, an estimated −4.86 Elo with a paired interval of −43.19 to +33.13. Its search could skip a capture when the policy assigned a very low prior. We then added a final quiescence check of visited candidates, remaining captures and promotions, and up to four additional quiet candidates. Both students use the same trained weights. The second trial reused the baseline and openings after this adjustment. Treat the intervals as exploratory because of this reuse.

All three runs used [the same 50 openings](../mcts/fixtures.json), reversed colors, 40 MCTS simulations per move, rook and queen tables and 3,000 Stockfish nodes per reply. This measures the engine changes together. Equal simulation counts allow different amounts of work per move. The browser can use additional parallel workers and other tablebases. Stockfish was the training teacher and match opponent. It supplied no moves to Jonathan during these matches.

Every game was replayed with python-chess. The report converts pooled score fractions using 400 × log10(p / (1 − p)), then subtracts the baseline. It resamples whole opening groups 50,000 times, preserving both colors and all five settings. A result must improve at least three settings and have a lower confidence bound above zero for promotion. The final student improved at 4 settings. This experiment cannot establish an absolute human rating. Test with fresh openings and other opponents before generalizing.

## Training data and architecture

- One million distinct rated game IDs from January–March 2015 provide opening counts. The fourth ply yields 22,828 distinct move sequences for frequency-weighted neural pretraining. The opening book combines early move counts with extra weight for winning Black replies in popular lines up to eight plies. The model learned from opening segments of those games.
- Stockfish 19 Lite analyzed one position from each of 40,000 games in the earlier [rated selection](../residual/selection.json) with a 1,536-node target and a median reported depth of seven. Labels include a preferred move and a score. The last 4,000 positions selected hyperparameters. Five training records with overlapping validation positions were removed, leaving 35,995. Opening pretraining and the teacher set can share source games.
- The network consumes twelve 8×8 piece planes from the moving side’s perspective. An eight-channel convolution and two residual convolutions feed origin and destination logits plus a scalar value. The value target is tanh of the centipawn score divided by 400. The MCTS policy masks illegal choices and handles promotion type. The spatial prediction influences root priors and values of up to four replies.
- Training samples with replacement, prioritizing high loss and 3,977 tactical examples including winning captures, checks, mating lines and promotions. Of 75 positive mate examples, 22 are immediate mates available under **Openings → Mate in one**.
- Two AdamW learning rates competed over six epochs each. At 0.003, epoch six reduced validation value MSE from 0.7971 to 0.2095. Exact origin and destination agreement rose from 1.45% to 7.50% before legal filtering. This statistic measures the standalone spatial head. The match tests the full move selector.
- Retraining from the bundled inputs on CPU reproduced the exported spatial weights byte for byte. Browser CPU inference matched the PyTorch parity sample. The WebGPU path passed via Chromium’s software adapter. Device speed depends on the hardware.

[Run it locally](../SETUP.md#13-reproduce-34-on-your-own-computer) · [All training inputs](samples.zst) · [Fit history](fit.json) · [Opening source counts](sources.json) · [Teacher summary](teacher.json) · [Mate samples](tactics.json)
