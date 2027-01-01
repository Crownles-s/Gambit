export const defaultAccent = "#edb675";
export function normalizeAccent(value) {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value)
    ? value.toLowerCase()
    : defaultAccent;
}
// Keep bright picks exact and lift dark ones for text against walnut panels.
export function accentInk(hex) {
  const rgb = normalizeAccent(hex)
    .slice(1)
    .match(/../g)
    .map((v) => parseInt(v, 16));
  const light = rgb[0] * 0.299 + rgb[1] * 0.587 + rgb[2] * 0.114;
  const mix = light < 165 ? (165 - light) / (255 - light) : 0;
  return (
    "#" +
    rgb
      .map((n) =>
        Math.round(n + (255 - n) * mix)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")
  );
}
export function recommend(cores, memory, reduced) {
  const low = cores <= 2 || (memory > 0 && memory <= 2);
  return {
    power: low ? "Battery" : "Balanced",
    workers: low || cores < 6 ? "1" : cores < 10 ? "2" : "3",
    motion: low || reduced ? "Off" : "Subtle",
  };
}
export function nextRelease(current, release) {
  const tag = release?.tag_name;
  if (
    typeof tag !== "string" ||
    !/^v(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/.test(tag) ||
    release.draft ||
    release.prerelease
  )
    return null;
  const a = tag.slice(1).split(".").map(Number),
    b = current.split(".").map(Number);
  for (let i = 0; i < 3; i++)
    if (a[i] !== b[i]) return a[i] > b[i] ? tag : null;
  return null;
}
const el = (id) => document.getElementById(id);
export function manualUpdates() {
  const button = el("checkUpdates"),
    status = el("updateStatus"),
    link = el("releaseLink");
  button.onclick = async () => {
    button.disabled = true;
    link.hidden = true;
    status.textContent = "Checking the latest public release…";
    try {
      const reply = await fetch(
        "https://api.github.com/repos/Crownles-s/Gambit/releases/latest",
        {
          credentials: "omit",
          redirect: "error",
          cache: "no-store",
          referrerPolicy: "no-referrer",
          signal: AbortSignal.timeout(7000),
        },
      );
      if (!reply.ok) throw Error();
      const release = await reply.json();
      if (typeof release.tag_name !== "string") throw Error();
      const tag = nextRelease(
        el("edition").textContent.split(" · ")[1],
        release,
      );
      if (tag) {
        status.textContent =
          "Gambit " + tag + " is available. Install it manually when ready.";
        link.href = "https://github.com/Crownles-s/Gambit/releases/tag/" + tag;
        link.hidden = false;
      } else status.textContent = "No newer stable version found.";
    } catch {
      status.textContent =
        "Release information unavailable. Check the connection and try again.";
    } finally {
      button.disabled = false;
    }
  };
}

export function setupGuide({ storage, prefs, apply, save, reduced }) {
  const cores = navigator.hardwareConcurrency || 2;
  const advice = recommend(cores, navigator.deviceMemory, reduced.matches);
  const guide = el("setupGuide"),
    notice = el("welcome");
  el("suggestion").textContent =
    advice.power + " recommended · " + cores + " logical processors";
  notice.hidden =
    storage.read("setup69") === true || !!storage.read("courtOptions");
  function dismiss() {
    storage.write("setup69", true);
    notice.hidden = true;
  }
  function show() {
    el("hardwareAdvice").textContent =
      "For " +
      cores +
      " logical processors we suggest " +
      advice.power +
      " with " +
      advice.workers +
      " search worker" +
      (advice.workers === "1" ? "" : "s") +
      ". Fine-tune this later in Settings.";
    el("guidePower").value = advice.power;
    el("guideMotion").checked = advice.motion === "Off";
    el("guideAccent").value = prefs.accent;
    guide.showModal();
  }
  el("guidedSetup").onclick = el("setupAgain").onclick = show;
  el("skipSetup").onclick = dismiss;
  el("applySetup").onclick = () => {
    const power = el("guidePower").value;
    const selection = {
      power,
      workers:
        power === "Battery"
          ? "1"
          : power === "Performance"
            ? "Auto"
            : advice.workers,
      motion: el("guideMotion").checked ? "Off" : "Subtle",
      accent: normalizeAccent(el("guideAccent").value),
    };
    for (const [key, value] of Object.entries(selection)) {
      prefs[key] = value;
      el("pref-" + key).value = value;
    }
    save();
    apply();
    dismiss();
    guide.close();
  };
}
