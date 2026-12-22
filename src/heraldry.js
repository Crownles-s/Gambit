// Original charges on a stepped heater shield. All coordinates share a 24px grid.
// Notation remains available in the accessible name, even without a symbol font.
const charges = {
  Brilliant:
    "M11 3h2v4h2v2h2v1h3v2h-3v1h-2v2h-2v4h-2v-4H9v-2H7v-1H4v-2h3V9h2V7h2z M5 4h2v2H5z M17 4h2v2h-2z M11 10v2h2v-2z",
  Great:
    "M16 4h4v4h-2v2h-2v2h-2v2h2v2h-3v-1h-2v2H9v2H6v-3h2v-2h2v-2H9V9h2v2h2V9h1V7h2z",
  Best: "M5 6h2v2h2v2h1V7h1V5h2v2h1v3h1V8h2V6h2v5h-1v3H6v-3H5z M6 15h12v2H6z",
  Excellent:
    "M10 4h4v2h2v2h2v3h-2v2h-2v2h-1v3h-2v-3h-1v-2H8v-2H6V8h2V6h2z M11 7v2H9v2h2v2h2v-2h2V9h-2V7z",
  Good: "M18 5h2v4h-2v2h-2v2h-2v2h-2v2H9v-2H7v-2H5V9h2v1h2v2h2v-1h2V9h2V7h3z",
  Book: "M4 6h5v1h2v10H9v-1H4z M13 7h2V6h5v10h-5v1h-2z M6 9v1h3V9z M15 9v1h3V9z M6 12v1h3v-1z M15 12v1h3v-1z",
  Forced: "M12 5h2v2h2v2h2v1h2v3h-2v1h-2v2h-2v2h-2v-5H5v-3h7z",
  Inaccuracy: "M8 4h8v4h-2v4h-1v1h-2v-1h-1V8H8z M10 15h4v3h-4z",
  Mistake: "M8 4h8v1h2v6h-2v1h-2v2h-4v-4h2V9h2V7h-4v2H6V6h2z M10 15h4v3h-4z",
  Miss: "M5 5h4v2h2v2h2V7h2V5h4v4h-2v2h-2v1h2v2h2v3h-4v-2h-2v-2h-2v2H9v2H5v-3h2v-2h2v-1H7V9H5z",
  Blunder:
    "M8 4h8v1h2v2h1v6h-2v1h-1v3h-2v-2h-1v2h-2v-2h-1v2H8v-3H7v-1H5V7h1V5h2z M7 8v3h4V9H9V8z M17 8h-2v1h-2v2h4z M11 12v2h2v-2z",
};
export function crest(verdict, notation, color) {
  const icon = document.createElement("span");
  icon.className = "medal";
  icon.title = verdict + " · " + notation;
  icon.setAttribute("role", "img");
  icon.setAttribute("aria-label", icon.title);
  // Only locally defined paths and colors are used in the SVG.
  icon.innerHTML = `<svg viewBox="0 0 24 26" aria-hidden="true" shape-rendering="crispEdges">
    <path fill="#29131a" d="M1 0h22v15h-2v3h-2v2h-2v2h-3v3h-4v-3H7v-2H5v-2H3v-3H1z"/>
    <path fill="#bd7f46" d="M2 1h20v13h-2v3h-2v2h-2v2h-3v2h-2v-2H8v-2H6v-2H4v-3H2z"/>
    <path fill="#ffe1a2" d="M2 1h20v2H4v11H2z M4 14h2v3H4z M6 17h2v2H6z M8 19h3v2H8z"/>
    <path fill="${color}" d="M4 3h16v11h-2v3h-2v2h-3v2h-2v-2H8v-2H6v-3H4z"/>
    <path fill="#160c17" opacity=".18" d="M12 3h8v11h-2v3h-2v2h-3v2h-1z"/>
    <path fill="#2e1617" opacity=".58" fill-rule="evenodd" transform="translate(0 1)" d="${charges[verdict]}"/>
    <path fill="#fff0be" fill-rule="evenodd" d="${charges[verdict]}"/>
  </svg>`;
  return icon;
}
