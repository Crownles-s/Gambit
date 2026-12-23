import { drawSeason } from "./seasonPanel.js";
import { trends, practiceStats } from "./progress.js";
import { player } from "./record.js";
import { practice } from "./academy.js";

const el = (id) => document.getElementById(id);
function node(type, text, cls) {
  const n = document.createElement(type);
  if (text != null) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
function bar(label, value, detail) {
  const row = node("div", null, "courtBar"),
    meter = node("progress");
  meter.max = 100;
  meter.value = value;
  meter.setAttribute("aria-label", label);
  row.append(node("span", label), node("b", value + "% · " + detail), meter);
  return row;
}
function practiceButton(text, tasks) {
  const button = node("button", text, "ink");
  button.onclick = () => practice(null, tasks);
  return button;
}
export function progressPanel() {
  const p = player(),
    summary = trends(p, Number(el("courtWindow").value), el("courtSide").value),
    root = el("courtBreakdown");
  drawSeason(p, Number(el("courtWindow").value), el("courtSide").value);
  root.replaceChildren();
  if (!summary.count)
    root.append(
      node(
        "p",
        "No duels match this selection. Play Jonathan to start your record.",
      ),
    );
  else {
    const {
      count,
      wins,
      draws,
      losses,
      best,
      score,
      change,
      quality,
      reviewed,
      families,
      lessons,
    } = summary;
    root.append(
      node(
        "strong",
        score + "% score · " + wins + "W " + draws + "D " + losses + "L",
      ),
      node(
        "p",
        count +
          (count === 1 ? " duel" : " duels") +
          " · Best win streak " +
          best +
          (change === null
            ? ""
            : " · " +
              (change > 0 ? "+" : "") +
              change +
              " pts vs previous " +
              count),
      ),
    );
    for (const team of summary.sides)
      if (team.count)
        root.append(
          bar(
            team.side === "w" ? "White" : "Black",
            team.score,
            team.count + " played",
          ),
        );
    root.append(node("h4", "Opening record"));
    if (!families.length)
      root.append(
        node("p", "An opening appears after three duels in this selection."),
      );
    for (const row of families.slice(0, 5))
      root.append(bar(row.name, row.score, row.count + " played"));
    if (families[0]?.score < 50)
      root.append(
        node(
          "p",
          "Revisit " +
            families[0].name +
            " in Openings. Compare your first departure from the book.",
        ),
      );
    root.append(
      node("h4", "Move quality · " + reviewed + " of " + count + " reviewed"),
    );
    if (!quality.length)
      root.append(
        node(
          "p",
          "New completed reviews add phase scores for your non-book decisions.",
        ),
      );
    for (const row of quality)
      root.append(
        bar(
          row.name,
          row.score,
          row.count + (row.count === 1 ? " move" : " moves"),
        ),
      );
    if (lessons.length) {
      root.append(node("h4", "Practice by theme"));
      for (const t of lessons.slice(0, 3)) {
        const line = node("div", null, "themePractice");
        line.append(node("span", t.name + " · " + t.count + " missed"));
        if (t.tasks.length)
          line.append(practiceButton("Train " + t.tasks.length, t.tasks));
        root.append(line);
      }
    }
  }
  const { due, attempts, clean, mastered } = practiceStats(p);
  const target = el("courtPractice");
  target.replaceChildren(
    node("h4", "Academy · All saved puzzles"),
    node(
      "p",
      mastered +
        " mastered · " +
        (attempts
          ? clean +
            (clean === 1 ? " clean solve in " : " clean solves in ") +
            attempts +
            (attempts === 1 ? " attempt" : " attempts")
          : "No attempts yet"),
    ),
  );
  if (due.length)
    target.append(
      practiceButton("Practise " + due.length + " due or new", due),
    );
  else
    target.append(
      node(
        "p",
        p.puzzles.length
          ? "All caught up. Return when a puzzle is due."
          : "Duel mistakes become personal puzzles after a review.",
      ),
    );
}
