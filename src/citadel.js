// Horizontal spans in a 16x16 tile. The bottom three ranks form a common plinth.
const shapes = {
  k: [
    "",
    "78",
    "69",
    "78",
    "4b",
    "3c",
    "3c",
    "4b",
    "69",
    "5a",
    "69",
    "5a",
    "4b",
  ],
  q: [
    "",
    "",
    "78",
    "23 78 cd",
    "24 69 bd",
    "25 69 ad",
    "3c",
    "4b",
    "5a",
    "4b",
    "69",
    "5a",
    "4b",
  ],
  b: [
    "",
    "78",
    "78",
    "69",
    "57 99",
    "46 9b",
    "45 8b",
    "5a",
    "69",
    "5a",
    "69",
    "5a",
    "4b",
  ],
  n: [
    "",
    "55 99",
    "56 89",
    "4a",
    "3b",
    "2c",
    "1c",
    "15 7c",
    "13 6c",
    "5c",
    "4b",
    "4b",
    "3c",
  ],
  r: [
    "",
    "",
    "24 78 bd",
    "24 78 bd",
    "2d",
    "3c",
    "4b",
    "5a",
    "5a",
    "5a",
    "5a",
    "4b",
    "4b",
  ],
  p: ["", "", "", "78", "69", "5a", "5a", "69", "5a", "69", "78", "69", "5a"],
};
const cache = new Map();
export function citadel({ type, color }) {
  const key = color + type;
  if (cache.has(key)) return cache.get(key);
  const grid = Array.from({ length: 16 }, () => Array(16).fill(false));
  [...shapes[type], "3c", "2d", "2d"].forEach((line, y) => {
    for (const span of line.split(" "))
      for (let x = parseInt(span[0], 16); x <= parseInt(span[1], 16); x++)
        grid[y][x] = true;
  });
  const c = document.createElement("canvas");
  c.width = c.height = 16;
  const g = c.getContext("2d"),
    light = color === "w";
  const colors = light
    ? ["#321c20", "#fffbea", "#f3d59c", "#bb7e47", "#bf642b"]
    : ["#150f18", "#9e6952", "#58312c", "#35222b", "#edb75d"];
  grid.forEach((row, y) =>
    row.forEach((on, x) => {
      if (!on) return;
      let shade =
        !row[x - 1] || !row[x + 1] || y === 15 || !grid[y - 1]?.[x]
          ? 0
          : x < 6
            ? 1
            : x < 9
              ? 2
              : 3;
      if ((y === 13 || (y === 9 && type !== "n")) && shade) shade = 4;
      if (type === "n" && x === 5 && y === 5) shade = 0;
      if (type === "k" && y < 4) shade = 4;
      g.fillStyle = colors[shade];
      g.fillRect(x, y, 1, 1);
    }),
  );
  const url = c.toDataURL();
  cache.set(key, url);
  return url;
}
