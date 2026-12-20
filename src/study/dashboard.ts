import { join } from "node:path";
import { paths, writePrivateFile } from "../config.js";
import { learningSummary } from "./plan.js";
import { withStudy } from "./store.js";

function escapeHtml(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

export async function studyDashboard() {
  const courses = await withStudy(store => store.courses());
  const now = Date.now();
  const sections = [];
  for (const course of courses) {
    const stats = learningSummary(course.skills, now);
    const accuracy = stats.independentAccuracy === null ? "Awaiting evidence" : `${Math.round(stats.independentAccuracy * 100)}%`;
    const rows = [];
    for (const skill of course.skills) {
      const due = Boolean(skill.nextReview && Date.parse(skill.nextReview) <= now);
      rows.push(`
        <tr data-due="${due}" data-mastered="${skill.masteryLevel === 5}">
          <th scope="row"><details><summary>${escapeHtml(skill.name)}</summary>
            <p>${escapeHtml(skill.objective)}</p>
            ${skill.misconceptions.length ? `<p>Recorded misconceptions<br>${escapeHtml(skill.misconceptions.join(", "))}</p>` : ""}
          </details></th>
          <td><meter min="0" max="5" value="${skill.masteryLevel}"></meter> ${skill.masteryLevel}/5</td>
          <td>${skill.correctAttempts}/${skill.independentAttempts}</td>
          <td>${due ? "Due · " : ""}${skill.nextReview?.slice(0, 10) ?? "Unscheduled"}</td>
        </tr>`);
    }
    sections.push(`
      <section>
        <h2>${escapeHtml(course.name)}</h2>
        <p>${stats.mastered}/${stats.mapped} mastered · ${stats.assessed} assessed · ${stats.due} due for review · ${accuracy} independent accuracy</p>
        <div class="scroll"><table>
          <thead><tr><th scope="col">Skill</th><th scope="col">Mastery</th><th scope="col">Independent correct</th><th scope="col">Next review (UTC)</th></tr></thead>
          <tbody>${rows.join("")}</tbody>
        </table></div>
      </section>`);
  }
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Am I Cooked · Study progress</title>
<style>
  :root { color-scheme: light dark; font: 16px/1.5 system-ui, sans-serif; }
  body { margin: 2rem auto; padding: 0 1rem; max-width: 64rem; }
  section { margin: 2rem 0; }
  h1, h2 { line-height: 1.2; }
  .scroll { overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; }
  th, td { text-align: left; border-bottom: 1px solid GrayText; padding: .6rem; vertical-align: top; }
  td { white-space: nowrap; }
  summary { cursor: pointer; }
  meter { width: 4rem; }
  select { font: inherit; }
</style>
</head>
<body>
<main>
  <h1>Study progress</h1>
  <p>Snapshot from ${new Date(now).toISOString().slice(0, 10)} (UTC). Run <code>amicooked study dashboard</code> to refresh.</p>
  ${sections.length ? `<label>Show skills <select id="filter">
    <option value="all">All</option><option value="due">Due for review</option><option value="practice">Below mastery</option>
  </select></label>` : "<p>Start an adaptive study session with your AI app to map your first course.</p>"}
  <p id="empty" hidden role="status">No skills match this filter.</p>
  ${sections.join("")}
</main>
<script>
  document.querySelector("#filter")?.addEventListener("change", event => {
    const filter = event.target.value;
    let matches = 0;
    for (const section of document.querySelectorAll("section")) {
      let visible = 0;
      for (const row of section.querySelectorAll("tbody tr")) {
        row.hidden = (filter === "due" && row.dataset.due !== "true") ||
          (filter === "practice" && row.dataset.mastered === "true");
        if (!row.hidden) visible++;
      }
      section.hidden = visible === 0;
      matches += visible;
    }
    document.querySelector("#empty").hidden = matches > 0;
  });
</script>
</body>
</html>
`;
  const file = join(paths().home, "study", "dashboard.html");
  writePrivateFile(file, html);
  console.log(file);
  return 0;
}
