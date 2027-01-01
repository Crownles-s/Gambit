import {
  normalizeAccent,
  accentInk,
  defaultAccent,
  setupGuide,
  manualUpdates,
} from "./candidate.js";
import { storagePage } from "./storageSettings.js";
import { asset } from "./assets.js";
import { player, persist } from "./record.js";
const $ = (id) => document.getElementById(id),
  root = document.body;
const system = matchMedia("(prefers-reduced-motion: reduce)");
export const prefs = {};
export const quiet = () =>
  system.matches || prefs.motion === "Off" || prefs.power === "Battery";
let tracks = [],
  sound = true;
export function syncAudio(enabled = sound) {
  sound = enabled;
  tracks.forEach((track, i) => {
    track.volume = (i ? prefs.ambient : prefs.music) / 100;
    if (enabled && !document.hidden && track.volume) {
      if (track.paused) track.play().catch(() => {});
    } else track.pause();
  });
}
export function portrait(you, active, check, level) {
  if (!prefs.faces) return null;
  const pic = document.createElement("canvas");
  pic.width = pic.height = 16;
  pic.className = "knightFace";
  pic.setAttribute("aria-hidden", "true");
  const pen = pic.getContext("2d");
  const metal = you ? "#ffe7ae" : "#b9c8ce";
  const plume = you
    ? { Rose: "#df705b", Pine: "#70b397", Azure: "#649ddb" }[player().plume] ||
      "#df705b"
    : prefs.regalia
      ? {
          gentle: "#8baa76",
          classic: "#8d91d4",
          tree: "#d15a48",
          deep: "#f2b241",
          adaptive: "#519e9c",
          elo: "#b892d1",
        }[level]
      : "#aa6b51";
  const colors = {
    o: "#21151c",
    a: plume,
    b: metal,
    c: "#77616a",
    w: "#fff8da",
    g: "#e7ad50",
  };
  const rows = [
    ".....oooooo.....",
    "....oaaaaaao....",
    "....oaoooaao....",
    ".....oooooao....",
    "....owbbbcoc....",
    "...owbbbbcco....",
    "...obbggbbco....",
    "..obbbbbbbbco...",
    "..ooooooooooo...",
    "..ocoooooooco...",
    "...obbbgbbco....",
    "...obobgboco....",
    "...ocobgboco....",
    "....occbcco.....",
    "..oaaooooaoao...",
    ".oaaacggcaaaao..",
  ];
  rows.forEach((line, y) =>
    [...line].forEach((c, x) => {
      if (colors[c]) {
        pen.fillStyle = colors[c];
        pen.fillRect(x, y, 1, 1);
      }
    }),
  );
  pen.fillStyle = check && active ? "#ff7145" : active ? "#ffe991" : "#fff5cd";
  for (const x of [4, 9])
    pen.fillRect(x, 9, active && prefs.expressions ? 1 : 2, 1);
  if (prefs.expressions && active)
    pic.classList.add(check ? "concern" : "thinking");
  if (prefs.expressions && !you && !active) {
    pen.fillStyle = "#32202a";
    pen.fillRect(5, 8, 2, 1);
    pen.fillRect(8, 8, 2, 1);
  }
  return pic;
}
export function startCourt({
  storageBusy,
  storage,
  sound: enabled,
  refresh,
  pause,
  resume,
}) {
  const safe = location.hash === "#safe";
  const saved = safe
    ? {
        power: "Battery",
        gpu: false,
        workers: "1",
        motion: "Off",
        intro: false,
        scale: 100,
        cursor: false,
      }
    : storage.read("courtOptions") || {};
  const restart = () => {
    if (storageBusy()) {
      $("prefHelp").textContent =
        "Stop the current search or training before restarting.";
      return;
    }
    if (
      !confirm(
        safe
          ? "Restart with saved settings?"
          : "Restart temporarily with basic display settings and GPU disabled?",
      )
    )
      return;
    location.hash = safe ? "" : "safe";
    location.reload();
  };
  $("safeMode").textContent = safe ? "Exit safe mode" : "Safe mode";
  $("safeMode").onclick = restart;
  $("safeExit").hidden = !safe;
  $("safeExit").onclick = restart;
  document.addEventListener("keydown", (e) => {
    if (
      e.key === "F8" &&
      !e.repeat &&
      $("match").hidden &&
      !document.querySelector("dialog[open]")
    ) {
      e.preventDefault();
      restart();
    }
  });
  const screens = {
    training: "Training",
    book: "Openings",
    report: "Game analysis",
    arena: "Spectator",
    academy: "Lessons",
    kingdom: "Player profile",
    setup: "Play",
    importer: "Import game",
  };
  for (const [id, name] of Object.entries(screens)) {
    const screen = $(id);
    screen.classList.add("gameScreen");
    const back = screen.querySelector(".close");
    back.innerHTML = '<span aria-hidden="true">‹</span> Back';
    back.title = "Return from " + name;
    back.setAttribute("aria-label", "Back");
    if (
      ["training", "setup", "academy", "book", "kingdom", "importer"].includes(
        id,
      )
    ) {
      const flags = document.createElement("div");
      flags.className = "banners";
      flags.setAttribute("aria-hidden", "true");
      for (const tone of ["light", "dark"]) {
        const img = new Image();
        img.src = asset(
          "./pieces/" +
            tone +
            "-" +
            {
              training: "rook",
              setup: "knight",
              academy: "pawn",
              book: "bishop",
              kingdom: "king",
              importer: "queen",
            }[id] +
            ".png",
        );
        flags.append(img);
      }
      screen.prepend(flags);
    }
    const heading = document.createElement("div");
    heading.className = "chapter";
    heading.textContent = "Gambit   /   " + name;
    screen.prepend(heading);
    new MutationObserver(() => {
      if (screen.open) screen.scrollTop = 0;
    }).observe(screen, { attributes: true, attributeFilter: ["open"] });
  }
  const pages = [
    [
      ["scene", "Courtyard", ["Auto", "Day", "Sunset", "Night"], "Sunset"],
      ["scale", "Menu size", [75, 85, 100, 110, 125, 150], 100],
      ["motion", "Motion", ["Full", "Subtle", "Off"], "Subtle"],
      ["speed", "Piece speed", [60, 80, 100, 125, 150], 100],
      [
        "power",
        "Power profile",
        ["Balanced", "Performance", "Battery"],
        "Balanced",
      ],
      ["fps", "Show FPS", true, false],
      ["cursor", "Pixel cursor", true, true],
      ["intro", "Title intro", true, true],
      ["hideEval", "Hide live evaluation", true, false],
      ["hideHints", "Hide hints", true, false],
      ["hideFaces", "Hide duel portraits", true, false],
      ["hideLog", "Hide move list", true, false],
    ],
    [
      ["frame", "Carved frame", true, true],
      [
        "palette",
        "Board",
        ["Profile", "Walnut", "Heather", "Fjord", "High contrast"],
        "Profile",
      ],
      ["pieces", "Duel pieces", ["Classic", "Citadel"], "Classic"],
      [
        "finish",
        "Piece finish",
        ["walnut", "amber", "slate", "ivory"],
        $("pieceFinish").value,
      ],
      ["accessible", "Patterned move markers", true, false],
      ["flourish", "Promotion and victory effects", true, true],
      ["turn", "Turn indicator", true, true],
    ],
    [
      ["workers", "MCTS worker limit", ["Auto", "1", "2", "3"], "Auto"],
      [
        "simulations",
        "Simulation budget per worker",
        [0, 64, 128, 256, 512, 1024, 2048],
        0,
      ],
      [
        "think",
        "Untimed search (ms, 0 auto)",
        [0, 250, 500, 1000, 2000, 5000],
        0,
      ],
      [
        "cache",
        "Evaluation cache entries per worker",
        [512, 2048, 4096, 8192],
        4096,
      ],
      ["gpu", "Allow WebGPU", true, true],
      ["gentleTraining", "Quiet neural self-play", true, true],
      ["faces", "Knight portraits", true, true],
      ["expressions", "Expressions", true, true],
      ["regalia", "Difficulty colours", true, true],
      ["dialogue", "After-game dialogue", true, true],
      ["reactions", "Review comments", true, true],
      [
        "plume",
        "Your crest",
        ["Rose", "Pine", "Azure"],
        player().plume || "Rose",
      ],
    ],
    [
      ["music", "Lute music", 100, 0],
      ["ambient", "Courtyard ambience", 100, 0],
      ["effects", "Game sounds", 100, 85],
    ],
  ];
  const tabs = [...$("prefTabs").children];
  let category = 0;
  const tips = {
    power:
      "Battery reduces search load and disables WebGPU. Performance allows longer untimed searches.",
    gpu: "Try GPU inference when available. A failed operation returns to CPU search.",
    cache: "Larger caches use more memory for each search worker.",
    workers: "Limit concurrent workers in untimed MCTS duels.",
    simulations:
      "Auto adjusts effort to the clock. The move time limit can finish a search early.",
    think: "Milliseconds for untimed searches. Zero uses the automatic budget.",
    gentleTraining: "Leave extra CPU time for foreground games.",
    motion: "System reduced-motion preferences always take priority.",
    scale: "Adjust interface size independently of Windows scaling.",
  };
  function tab(n) {
    category = n;
    $("resetCategory").hidden = n === pages.length;
    if (n === pages.length) refreshStorage();
    tabs.forEach((b, i) => {
      b.setAttribute("aria-pressed", i === n);
      $("prefPages").children[i].hidden = n !== i;
    });
  }
  function save() {
    if (!safe) storage.write("courtOptions", prefs);
  }
  pages.forEach((items, n) => {
    const page = document.createElement("section");
    $("prefPages").append(page);
    tabs[n].onclick = () => tab(n);
    items.forEach(([key, label, type, initial]) => {
      const choices = Array.isArray(type);
      const control = document.createElement(choices ? "select" : "input");
      let v = key === "plume" ? initial : (saved[key] ?? initial);
      if (choices) {
        if (!type.includes(v)) v = initial;
        for (const option of type)
          control.add(
            new Option(
              ["think", "simulations", "cache"].includes(key)
                ? option || "Auto"
                : typeof option === "number"
                  ? option + "%"
                  : option,
              option,
            ),
          );
        control.value = v;
      } else if (type === true) {
        control.type = "checkbox";
        control.checked = v;
      } else {
        control.type = "range";
        control.min = 0;
        control.max = type;
        control.value = v;
      }
      prefs[key] = v;
      control.id = "pref-" + key;
      const line = document.createElement("label");
      line.append(label, control);
      if (tips[key]) {
        control.title = tips[key];
        control.setAttribute("aria-description", tips[key]);
        control.onfocus = control.onmouseenter = () => {
          $("prefHelp").textContent = tips[key];
        };
      }
      page.append(line);
      control.oninput = () => {
        const val =
          type === true
            ? control.checked
            : typeof initial === "number"
              ? Number(control.value)
              : control.value;
        if ((val === "Citadel" || val === "ivory") && !player().played) {
          control.value = prefs[key];
          $("pieceFinish").value = prefs.finish;
          $("prefHelp").textContent =
            "Complete a duel to unlock Citadel and ivory.";
          return;
        }
        prefs[key] = val;
        if (key === "plume") {
          player().plume = val;
          persist();
        }
        if (key === "finish") storage.write("finish", val);
        save();
        apply();
        if (n === 2 || key === "pieces") refresh();
      };
    });
  });
  prefs.accent = normalizeAccent(saved.accent);
  const accent = document.createElement("input"),
    palette = document.createElement("div");
  accent.id = "pref-accent";
  accent.type = "color";
  accent.value = prefs.accent;
  accent.setAttribute("aria-label", "Custom accent colour");
  palette.id = "accentPalette";
  palette.append("Accent colour");
  for (const [name, hex] of Object.entries({
    Amber: defaultAccent,
    Sage: "#9ad8ae",
    Blue: "#8ac5ff",
    Rose: "#ff99ac",
    Lilac: "#c9a8ff",
  })) {
    const swatch = document.createElement("button");
    swatch.title = name;
    swatch.dataset.color = hex;
    swatch.setAttribute("aria-label", name + " accent");
    swatch.style.background = hex;
    swatch.onclick = () => {
      accent.value = hex;
      accent.oninput();
    };
    palette.append(swatch);
  }
  palette.append(accent);
  $("prefPages").firstElementChild.prepend(palette);
  accent.oninput = () => {
    prefs.accent = accent.value;
    save();
    apply();
  };
  $("resetCategory").onclick = () => {
    if (!pages[category]) return;
    for (const [key, , type, initial] of pages[category]) {
      const control = $("pref-" + key);
      if (type === true) control.checked = initial;
      else
        control.value =
          key === "finish" ? "walnut" : key === "plume" ? "Rose" : initial;
      control.oninput();
    }
    if (category === 0) {
      accent.value = defaultAccent;
      accent.oninput();
    }
    $("prefHelp").textContent =
      tabs[category].textContent + " defaults restored.";
  };
  manualUpdates();
  setupGuide({ storage, prefs, apply, save, reduced: system });
  const storagePanel = document.createElement("section");
  $("prefPages").append(storagePanel);
  const refreshStorage = storagePage(storagePanel, storageBusy);
  tabs[pages.length].onclick = () => tab(pages.length);
  tab(0);
  tracks = [0, 1].map((i) => {
    const a = new Audio(asset("./audio/" + i + ".mp3"));
    a.loop = true;
    return a;
  });
  sound = enabled;
  $("pieceFinish").add(new Option("Ivory · one duel", "ivory"));
  $("pieceFinish").onchange = () => {
    $("pref-finish").value = $("pieceFinish").value;
    $("pref-finish").oninput();
  };
  $("minstrel").onchange = () => {
    prefs.music = $("minstrel").checked
      ? Number($("minstrelVolume").value) || 25
      : 0;
    save();
    apply();
  };
  $("minstrelVolume").oninput = () => {
    prefs.music = Number($("minstrelVolume").value);
    save();
    apply();
  };
  function sky() {
    const h = new Date().getHours();
    root.dataset.sky =
      prefs.scene === "Auto"
        ? h < 6 || h >= 20
          ? "Night"
          : h < 17
            ? "Day"
            : "Sunset"
        : prefs.scene;
  }
  setInterval(sky, 60000);
  function apply() {
    root.style.setProperty("--accent", prefs.accent);
    root.style.setProperty("--gold", accentInk(prefs.accent));
    for (const button of palette.querySelectorAll("button"))
      button.setAttribute(
        "aria-pressed",
        String(button.dataset.color === prefs.accent),
      );

    sky();
    for (const key of [
      "palette",
      "finish",
      "frame",
      "accessible",
      "turn",
      "cursor",
      "power",
    ])
      root.dataset[key] = prefs[key];
    for (const key of ["hideEval", "hideHints", "hideFaces", "hideLog"])
      root.classList.toggle(key, prefs[key]);
    root.dataset.motion = quiet() ? "Off" : prefs.motion;
    $("pref-music").title = prefs.music + "%";
    $("pref-ambient").title = prefs.ambient + "%";
    $("pref-effects").title = prefs.effects + "%";
    root.style.setProperty("--ui", prefs.scale / 100);
    $("pieceFinish").value = prefs.finish;
    $("minstrel").checked = prefs.music > 0;
    $("minstrelVolume").value = prefs.music || 25;
    $("pref-music").value = prefs.music;
    $("frameRate").hidden = !prefs.fps;
    syncAudio();
    schedule();
  }
  system.addEventListener("change", apply);
  document.addEventListener("visibilitychange", () => syncAudio());
  for (const event of ["pointerdown", "keydown"])
    document.addEventListener(event, () => syncAudio(), { once: true });
  const rest = $("rest"),
    match = $("match");
  function focus(on) {
    root.classList.toggle("focused", on);
    $("exitFocus").hidden = !on;
  }
  function settings() {
    if (!storagePanel.hidden) refreshStorage();
    $("pref-plume").value = player().plume || "Rose";
    $("prefHelp").textContent =
      "F11 fullscreen · P pause · F focus · S settings";
    $("preferences").showModal();
  }
  $("optionsGame").onclick = () => {
    if (!match.hidden) pause();
    settings();
  };
  $("restOptions").onclick = settings;
  $("resumeDuel").onclick = () => rest.close();
  $("leaveDuel").onclick = () => {
    $("home").click();
    rest.close();
  };
  rest.onclose = resume;
  $("pauseDuel").onclick = pause;
  $("focusDuel").onclick = () => focus(true);
  $("exitFocus").onclick = () => focus(false);
  new MutationObserver(() => {
    $("pauseDuel").hidden = $("focusDuel").hidden = match.hidden;
    if (match.hidden) focus(false);
  }).observe(match, { attributes: true, attributeFilter: ["hidden"] });
  document.addEventListener("keydown", (e) => {
    if (
      e.repeat ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      e.target.matches("input,textarea,select")
    )
      return;
    if (e.code === "KeyP" && rest.open && !$("preferences").open) {
      rest.close();
      return;
    }
    if (document.querySelector("dialog[open]")) return;
    if (e.code === "KeyS") $("optionsGame").click();
    if (match.hidden) return;
    if (e.code === "KeyF") focus(!root.classList.contains("focused"));
    if (e.code === "KeyP") pause();
  });
  const gate = document.querySelector(".gate");
  for (let i = 0; i < 5; i++) {
    const leaf = document.createElement("i");
    leaf.className = "leaf";
    leaf.style.cssText =
      "left:" + (5 + 16 * i) + "%;animation-delay:-" + i * 3.7 + "s";
    gate.append(leaf);
  }
  const intro = $("intro");
  function skip() {
    intro.hidden = true;
  }
  intro.onclick = skip;
  document.addEventListener("keydown", skip, { once: true });
  function pads() {
    try {
      return Array.from(navigator.getGamepads?.() || []);
    } catch {
      return [];
    }
  }
  let pending = false,
    last = performance.now(),
    frames = 0,
    held = false;
  function schedule() {
    if (!pending && (prefs.fps || pads().some(Boolean))) {
      pending = true;
      requestAnimationFrame(tick);
    }
  }
  function tick(t) {
    pending = false;
    if (++frames && t - last >= 800) {
      $("frameRate").textContent =
        Math.round((frames * 1000) / (t - last)) + " FPS";
      frames = 0;
      last = t;
    }
    const pad = pads().find(Boolean);
    if (pad) {
      const press = [0, 1, 4, 5, 9, 12, 13, 14, 15].find(
        (k) => pad.buttons[k]?.pressed,
      );
      if (press != null && !held) {
        const modal =
          [...document.querySelectorAll("dialog[open]")].find(
            (d) => d.matches(":modal") && d.querySelector(":focus"),
          ) || document.querySelector("dialog[open]");
        const zone = modal || document;
        const choices = [
          ...zone.querySelectorAll(
            "button:not(:disabled),select,summary,input",
          ),
        ].filter((x) => x.offsetWidth && x.tabIndex >= 0);
        const i = choices.indexOf(document.activeElement);
        if (press === 1) {
          if (modal) modal.requestClose ? modal.requestClose() : modal.close();
          else if (!match.hidden) pause();
        } else if (press === 9 && modal === rest) rest.close();
        else if (press === 9 && !modal) pause();
        else if ((press === 4 || press === 5) && i >= 0)
          choices[
            (i + (press === 4 ? -1 : 1) + choices.length) % choices.length
          ]?.focus();
        else if (
          (press === 14 || press === 15) &&
          i >= 0 &&
          choices[i].matches("select,input[type=range]")
        ) {
          const c = choices[i],
            d = press === 14 ? -1 : 1;
          if (c.tagName === "SELECT")
            c.selectedIndex = Math.max(
              0,
              Math.min(c.length - 1, c.selectedIndex + d),
            );
          else c.value = Number(c.value) + 5 * d;
          for (const ev of ["input", "change"])
            c.dispatchEvent(new Event(ev, { bubbles: true }));
        } else if (press === 0 && i >= 0) choices[i].click();
        else if (document.activeElement.closest("#board") && press >= 12)
          document.activeElement.dispatchEvent(
            new KeyboardEvent("keydown", {
              key: ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"][
                press - 12
              ],
              bubbles: true,
            }),
          );
        else
          choices[
            i < 0
              ? 0
              : (i + ([12, 14].includes(press) ? -1 : 1) + choices.length) %
                choices.length
          ]?.focus();
      }
      held = press != null;
    }
    schedule();
  }
  window.addEventListener("gamepadconnected", schedule);
  apply();
  try {
    if (prefs.intro && !quiet() && !sessionStorage.getItem("introSeen")) {
      sessionStorage.setItem("introSeen", "1");
      intro.hidden = false;
      setTimeout(skip, 950);
    }
  } catch {
    skip();
  }
}
