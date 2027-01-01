# Gambit credits and licenses

Gambit is an independent chess project. Each license below applies to its named component. Open **About → Download license notices** for this list and the bundled license texts. In that download, relative paths refer to the source repository. The npm versions are pinned in [package-lock.json](../package-lock.json).

## Chess engines and browser libraries

- [Stockfish 19](https://github.com/official-stockfish/Stockfish) by Tord Romstad, Marco Costalba, Joona Kiiski, Gary Linscott and [the Stockfish developers](https://github.com/nmrugg/stockfish.js/blob/v19.0.2/AUTHORS). The engine uses its own NNUE evaluation. Chris Bao ([sscg13](https://github.com/sscg13/Stockfish/tree/sf19-1mb)) contributed the [Stockfish 19 Lite network nn-61e7af4bb97d](https://tests.stockfishchess.org/nns?network_name=nn-61e7af4bb97d).
- [Stockfish.js 19.0.2](https://github.com/nmrugg/stockfish.js/tree/v19.0.2) by Nathan Rugg and contributors, © 2026 Chess.com, LLC. [GPLv3](../public/licenses/stockfish.txt) · [Source archive and build scripts](https://github.com/nmrugg/stockfish.js/archive/refs/tags/v19.0.2.tar.gz) · [Port acknowledgments](https://github.com/nmrugg/stockfish.js/tree/v19.0.2#thanks). The site copies the full, single-threaded and Lite single-threaded workers from npm. The portable build embeds the Lite single-threaded worker and supplies its WASM bytes through a local fetch wrapper in [portable.js](../tools/portable.js).
- [chess.js 1.4.0](https://github.com/jhlywa/chess.js) by Jeff Hlywa and contributors handles rules, legal moves and PGN. [BSD 2-Clause](../public/licenses/chess-js.txt)
- [fzstd 0.1.1](https://github.com/101arrowz/fzstd) by Arjun Barrett decodes Zstandard archives in the browser. [MIT](../public/licenses/fzstd.txt)

## Jonathan 8.0, 8.5 and Advanced Arena

The network shared by Jonathan 8.0 and 8.5 uses ten million training positions from the [Lichess CC0 evaluation database](https://database.lichess.org/#evals). The 7.9.10 value network used one million positions. Gambit’s additional validation bank uses 1,536 held-out positions from the same source. Tactical examples come from [Lichess puzzles](https://database.lichess.org/#puzzles). Training used PyTorch and NumPy. See [the model guide](MODEL.md) for the local training workflow.

Both releases use the [Stockfish network contributors’ CC0 auxiliary weights](https://github.com/official-stockfish/networks/blob/master/nn-37f18f62d772.nnue). The optional web inference path uses [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) by Microsoft and contributors, with the [MIT license](../public/ort/LICENSE) and [third-party notices](../public/ort/ThirdPartyNotices.txt).

Advanced Arena uses the Stockfish.js Lite engine credited above and the existing matched opening fixtures derived from the Lichess chess-openings catalogue. Gambit calculates relative performance ratings from game scores and uses Hoeffding’s inequality for the fixed-sample interval.

## Openings and training games

- Jonathan 3.4 uses the January–March 2015 [Lichess rated archives](https://database.lichess.org/) for opening counts and the January–August selection for position sampling. The games are CC0. [Source counts](distill/sources.json) · [Teacher sample digest](distill/teacher.json). Stockfish 19 Lite produced the evaluations and moves locally. The 22 checkmate puzzles were selected from those positions using chess.js. Gambit’s [two-bishop solver](../tools/v34/bishops.cpp) generated the new table. The spatial model was trained in PyTorch and exported to a JavaScript evaluator and a WGSL convolution kernel.

- [Lichess open database](https://database.lichess.org/) and its players contributed the January through August 2015 rated game records (CC0). Gambit 3.2 used 250,000 games for training and 10,000 for validation. January 2013 games supplied opening prefixes for the additional self-play. The [selection order](residual/selection.json) and [method](residual/README.md) accompany the weights. The pawn table was generated locally with Gambit’s retrograde solver.

- The [Lichess chess-openings contributors](https://github.com/lichess-org/chess-openings) provide all 3,865 named lines in the bundled snapshot under [CC0](../public/OPENINGS-LICENSE.txt). To refresh, download the five root TSV files into one folder. With python-chess installed, run `python tools/openings.py path/to/folder` from the repository root. Check the counts and terminal positions before releasing.
- The [Lichess standard rated database](https://database.lichess.org/) provides game records under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). January–February and April–June 2013 supplied 21,639 training games across two runs. March and July supplied held-out samples. [First manifest](lichess-manifest.json) · [Second manifest](lichess-15.json)
- The historical checkpoint used the first 400 accepted games from the [Alexander Alekhine collection maintained by usefulmove/chessdb](https://github.com/usefulmove/chessdb/blob/6254aa4763f72da19b2e22c145498dfd30fc64ef/AlexanderAlekhine.pgn). Stockfish 19 Lite generated [self-play records](selfplay.jsonl). See [Jonathan’s model history](MODEL.md) for the split, methods and evaluation limits.

The Gambit [tablebase generator](../tools/endings.cpp) produced the bundled three-piece ending tables locally. python-zstandard compresses them and fzstd reads them. The [experimental network](../src/treeWeights.json) uses Gambit’s [training code](../tools/reinforce.js), the Stockfish self-play records above and additional local self-play. See the [training recipe](MODEL.md#experimental-tree-search).

The [MCTS experiment](mcts/README.md) uses the [January 2013 Lichess standard rated archive](https://database.lichess.org/standard/lichess_db_standard_rated_2013-01.pgn.zst) under CC0, plus Gambit-generated self-play. The paired matches use 50 lines from Lichess chess-openings and Stockfish 19 Lite through Stockfish.js. The batch trainer uses PyTorch and NumPy. The independent replay check uses python-chess. The browser and headless players use chess.js. All component credits and licenses above continue to apply.

## Artwork, icons and type

- Pixel art by Varun Agarwal, CC BY 4.0. The app icons enlarge the light knight on a dark background. [Chess pieces, castle and clouds](https://github.com/varunswaika/pixel-assets/tree/b173177ad1d7e869d12719912f960fcc5eaeac35/sprites) · [Bundled license](../public/pieces/LICENSE) · [License summary](https://creativecommons.org/licenses/by/4.0/). Gambit scales and flips sprites, animates the scene and applies color filters to the castle and clouds.
- [Lucide 1.94.0](https://github.com/lucide-icons/lucide) by Lucide Icons and Contributors, ISC. Includes [Feather](https://github.com/feathericons/feather) by Cole Bemis, MIT. [Both notices](../public/licenses/lucide.txt)
- [Fontsource](https://github.com/fontsource/fontsource) distributes the four typefaces, each at package version 5.3.1 under the SIL Open Font License 1.1. [Pirata One](../public/licenses/pirata-one.txt) by Rodrigo Fuenzalida and Nicolas Massi, [Almendra](../public/licenses/almendra.txt) by Ana Sanfelippo, [DM Sans](../public/licenses/dm-sans.txt) by the DM Sans Project Authors and [Pixelify Sans](../public/licenses/pixelify-sans.txt) by the Pixelify Sans Project Authors.
- The landing page brief referenced [Wix WH-1271](https://www.wix.com/website-template/view/html/wh-1271). [Chess.com Game Review](https://www.chess.com/analysis) inspired the review layout. The desktop premove controls also take inspiration from Chess.com. Gambit implements its own classifications, performance ranges, [move shields](../src/heraldry.js) and learning logic. It uses no Chess.com account or proprietary review data.

## Development and optional training tools

- [Node.js](https://nodejs.org/), [npm](https://www.npmjs.com/), [Vite](https://github.com/vitejs/vite) and [Prettier](https://github.com/prettier/prettier) support development and builds. [Playwright](https://github.com/microsoft/playwright) drives optional browser checks. GitHub Actions and Pages support optional publishing.
- The [Python tools](../pyproject.toml) use [python-chess](https://github.com/niklasf/python-chess) by Niklas Fiekas and contributors, [NumPy](https://numpy.org/), [PyTorch](https://pytorch.org/), [python-zstandard](https://github.com/indygreg/python-zstandard) by Gregory Szorc and contributors, and [setuptools](https://setuptools.pypa.io/). Notebook support uses [Matplotlib](https://matplotlib.org/) and [Jupyter IPython Kernel](https://github.com/ipython/ipykernel). These install separately with their own notices.

## Desktop and online play

Gambit is independent of Lichess. The optional connection uses the [Lichess Bot API](https://lichess.org/api#tag/bot). Desktop builds use [Go](https://go.dev/), [go-webview2](https://github.com/jchv/go-webview2), [go-winloader](https://github.com/jchv/go-winloader), [x/sys](https://pkg.go.dev/golang.org/x/sys) and the [Microsoft WebView2](https://developer.microsoft.com/microsoft-edge/webview2/) loader on Windows. Notices accompany the release in desktop/licenses and the in-app credits.

## Jonathan 4.4 and 4.5

The 4.5 policy and value training run reuses the 3.4 Lichess and Stockfish samples and adds fresh Stockfish 19 Lite targets from Gambit’s saved Stockfish self-play traces. Stockfish 19 Lite also serves as the benchmark opponent. The headless search adapter uses chess.js 1.4.0. python-chess independently replays each reported game. See docs/v45 for the training record and match protocol.

## Syzygy and opening preparation

Online endgame study uses the [Lichess tablebase server](https://github.com/lichess-org/lila-tablebase) operated by Lichess. Credit to Ronald de Man for Syzygy and Bojun Guo for the seven-piece tables. The server and table files are external. The opening workshop uses the existing Lichess opening catalogue and your local archive.

## 4.9.1 trial

The matched games use the bundled Stockfish 19 Lite single-threaded engine, chess.js and the Lichess chess-openings catalogue. Teacher labels come from the archived 3.4 and 4.5 datasets credited above. Python-chess provides independent game replay. The optional duel lookup uses the same Lichess Syzygy service as the endgame workshop.

## Court music and finishes

The optional lute track and courtyard ambience were generated with OpenAI Sound for Gambit. They are bundled as MP3 loops. Move and result effects use the Web Audio API. Citadel tiles and knight portraits are original Gambit pixel art. The gold and pewter finishes recolor the existing credited piece artwork at display time.

## Offline reader and tables

Ronald de Man created Syzygy. The 35 WDL/DTZ pairs and source manifests come from the [chess 1.11.2 source distribution](https://pypi.org/project/chess/1.11.2/) test data. Optional files are served by Lichess. The [Fathom](https://github.com/jdart1/Fathom) reader and adapted FEN parser are bundled under the MIT license in desktop/licenses/Fathom.txt. The helper uses Zig's C compiler.
