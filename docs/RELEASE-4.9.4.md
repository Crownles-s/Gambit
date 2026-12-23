# Gambit 4.9.4 release checks

## Windows distribution

The Windows x64 app contains the UI, engine, local trainers and offline assets. Its host uses WebView2. Neither the desktop package nor the GitHub release builds a second OS installer. Source developers can still preview the UI and reproduce the research pipeline. The public website workflow has been removed. The updater now reads a Gambit.gambit payload. Install this version once with the Windows package when moving from an older updater.

## Verification record

- All 90 Node tests passed. They include rollback on cancelled fitting, MCTS sample separation, exact correction lookup, opening replay, storage recovery and the prior release’s matched game record.
- The embedded app ran an offline neural-only game against Stockfish 19 Lite set to 2000. Stockfish won. The app retained five corrections and a Forge update. Across 18 training positions, the average probability assigned to Stockfish’s move rose from 14.6% to 20.9%. First choices rose from four to five. The test restored the ledger after reloading, started MCTS coaching and confirmed the 500-game benchmark disables learning. These are isolated test profiles. No test weights ship to players.
- The streaming parser consumed one million synthetic PGNs, 55,000,000 bytes, with no skips in 32.7 seconds, using 31.0 CPU seconds and 50.5 MiB peak resident memory. This measures parsing only. It excludes decompression, legal replay, Stockfish and training. Reproduce with `node --max-old-space-size=96 tools/check_stream.js`.
- The production npm audit returned zero known advisories. Go module verification passed. Runtime notices for fonts, chess.js, fzstd, Lucide, Stockfish, Go and the Windows wrapper are packaged with the app.
- The Lichess fixture exercised simulated play and local review. No live BOT account was used. The Syzygy study passed with a fixed response and with the public response relayed through the test harness. Direct browser access was unavailable.
- Go tests passed for embedded content, cached updates, offline fallback and damaged cache recovery. The Windows binaries and native test program were cross-compiled. The packaging tool checked both PE headers and their embedded payloads.

## Pending native verification

Run the Windows workflow on a clean Windows runner before public release. It starts WebView2, verifies the extracted payload and checks setup cancellation, installation, replacement and removal. Builds are unsigned. Follow the dedicated BOT checks in the desktop guide before enabling any live challenges.
