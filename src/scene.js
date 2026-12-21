import { asset } from "./assets.js";
// Landscape layers share a low-resolution grid with the GitHub sprites.
const canvas = document.querySelector("#vista");
const ctx = canvas.getContext("2d");
ctx.imageSmoothingEnabled = false;
let seed = 5431;
function random() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}
function paint(color, x, y, w = 1, h = 1) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), w, h);
}
function circle(x, y, r, color) {
  for (let dy = -r; dy <= r; dy++) {
    const width = Math.floor(Math.sqrt(r * r - dy * dy));
    paint(color, x - width, y + dy, 2 * width + 1);
  }
}
const sky = ctx.createLinearGradient(0, 0, 0, 140);
["#29233e", "#593650", "#a54c60", "#df7256", "#ffb662", "#ffcf82"].forEach(
  (c, i) => sky.addColorStop(i / 5, c),
);
paint(sky, 0, 0, 192, 240);
for (let i = 0; i < 95; i++)
  paint(random() > 0.6 ? "#ffdea5" : "#eca080", random() * 192, random() * 83);
circle(87, 58, 27, "#ffb86e26");
circle(87, 58, 24, "#ffca803b");
circle(87, 58, 21, "#ffdda0");
circle(87, 56, 19, "#ffebbd");
for (let i = 0; i < 37; i++)
  paint(
    "#ffd18d77",
    random() * 192,
    45 + random() * 60,
    2 + Math.floor(random() * 23),
  );
function ridge(base, amplitude, color, frequency, phase, trees = false) {
  let noise = 0;
  for (let x = 0; x < 192; x++) {
    noise = noise * 0.88 + (random() - 0.5) * 3;
    const y =
      base +
      amplitude *
        (Math.sin(x * frequency + phase) + 0.4 * Math.sin(x * 0.17 + 0.2)) +
      noise;
    paint(color, x, y, 1, 240);
    if (trees && random() < 0.32) {
      let h = 3 + Math.floor(random() * 10);
      for (let i = 0; i < h; i++)
        paint(
          color,
          x - Math.floor(i * 0.17),
          y - h + i,
          Math.floor(i * 0.17) * 2 + 1,
          1,
        );
    }
  }
}
ridge(94, 10, "#bc5452", 0.066, 3);
ridge(105, 17, "#873d50", 0.046, 3);
ridge(119, 11, "#532f49", 0.059, 4, true);
// The keep sits on the wooded ridge above the far bank.
for (let x = 70; x < 192; x++) {
  const distance = Math.max(0, 103 - x, x - 146);
  const y = 87 + Math.floor(distance * 0.83 + Math.sin(x * 0.6) * 1.2);
  if (y < 130) paint("#512c3d", x, y, 1, 130 - y);
  if (distance > 1 && y < 125 && x % 3 === 1) {
    const h = Math.floor(4 + random() * 8);
    for (let i = 0; i < h; i++) {
      const width = Math.floor(i * 0.23);
      paint("#512c3d", x - width, y - h + i, 1 + width * 2, 2);
    }
  }
}
paint("#ea9364", 0, 130, 192, 110);
for (let i = 0; i < 540; i++)
  paint(
    ["#faac6d", "#ffdf8d", "#ab5352", "#b45955"][i % 4],
    random() * 192,
    130 + random() * 66,
    Math.floor(2 + random() * 15),
  );
for (const side of [0, 1]) {
  for (let x = 0; x < 80; x++) {
    const height = 104 + x * 0.96 + Math.sin(x * 0.13) * 5 + random() * 4;
    const px = side ? 191 - x : x;
    paint("#362234", px, height, 1, 145);
    if (random() < 0.5) {
      const h = Math.floor(4 + random() * 20);
      for (let y = 0; y < h; y++) {
        const r = Math.floor(y * 0.21 * random() + 0.5);
        paint("#362234", px - r, height - h + y, 2 * r + 1);
      }
    }
  }
}
for (let y = 177; y < 240; y++) {
  const depth = (y - 177) / 63;
  for (let x = 0; x < 192; x++) {
    const file = Math.floor((x - 96) / (23 + depth * 19));
    const rank = Math.floor(Math.log(1 + depth) * 5.3);
    const even = (rank + file) % 2 === 0;
    paint(even ? "#e5a36a" : "#6b3541", x, y);
  }
  paint("rgba(25,13,23," + depth * 0.88 + ")", 0, y, 192);
}
const gate = document.querySelector(".gate");
for (const [i, [x, y, size]] of [
  [4, 28, 24],
  [61, 23, 26],
  [20, 33, 14],
  [69, 37, 32],
  [-10, 37, 25],
].entries()) {
  const img = new Image();
  img.src = asset(
    "./scene/" + (size < 20 ? "cloud-small" : "cloud-large") + ".png",
  );
  img.className = "cloud";
  Object.assign(img.style, {
    left: x + "%",
    top: y + "%",
    width: size + "%",
    animationDelay: -i * 5 + "s",
  });
  gate.append(img);
}
const stars = document.querySelector(".sparkles");
for (let i = 0; i < 90; i++) {
  const star = document.createElement("span");
  const x = random() * 100,
    y = random() * 100;
  if (x > 25 && x < 75 && y > 73) continue;
  const size = i % 9 === 0 ? 10 + random() * 13 : random() * 3 + 1;
  star.style.cssText =
    "left:" +
    x +
    "%;top:" +
    y +
    "%;width:" +
    size +
    "px;height:" +
    size +
    "px;animation-delay:-" +
    random() * 5 +
    "s";
  if (size > 6) star.className = "glint";
  stars.append(star);
}
