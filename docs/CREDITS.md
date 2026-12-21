# Art, data and dependencies

- Pixel art by Varun Agarwal, CC BY 4.0. The [chess sprites, castle and clouds](https://github.com/varunswaika/pixel-assets/tree/b173177ad1d7e869d12719912f960fcc5eaeac35/sprites) are bundled as PNG files. The scene scales and flips sprites, adds motion and applies color filters to the castle and clouds. [License](../public/pieces/LICENSE)
- [Lichess chess openings](https://github.com/lichess-org/chess-openings) under [CC0](../public/OPENINGS-LICENSE.txt). All 3,865 lines from the five tables in the shipped snapshot are included. To update, place the repository’s root TSVs in one folder, then run `python tools/openings.py path/to/folder` with python-chess installed. Review line counts and any terminal positions in the tests before releasing changes.
- [Historical game source and training details](MODEL.md). The production model includes weights learned from move sequences.
- [chess.js](https://github.com/jhlywa/chess.js) handles browser rules and PGN. [License](../public/licenses/chess-js.txt)
- [Lucide](https://github.com/lucide-icons/lucide) supplies interface icons. [License](../public/licenses/lucide.txt)
- Fonts distributed through [Fontsource](https://github.com/fontsource/fontsource) include [Pinyon Script](../public/licenses/pinyon-script.txt), [Cormorant Garamond](../public/licenses/cormorant-garamond.txt), [DM Sans](../public/licenses/dm-sans.txt) and [Pixelify Sans](../public/licenses/pixelify-sans.txt).
- The optional Python tools use [python-chess](https://github.com/niklasf/python-chess), NumPy, Zstandard and PyTorch. Dependencies install from their own distributions.
