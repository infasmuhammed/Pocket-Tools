import {
  $,
  $all,
  compareSemverValues,
  output,
  parseSemverValue,
  resultGrid,
  setText,
} from "../core.js?v=fec78b0adb";

const init = (root) => {
  const run = () => {
    const a = parseSemverValue($("#sv-a", root).value);
    const b = parseSemverValue($("#sv-b", root).value);
    if (!a || !b) {
      $("#sv-status", root).className = "status-line error";
      $("#sv-status", root).textContent = "Use versions like 1.2.3, v2.0.0-beta.1 or 3.1.0+build.";
      $("#sv-cards", root).innerHTML = "";
      return setText("#sv-output", "Invalid semver input.", root);
    }
    const diff = compareSemverValues(a, b);
    const result = diff === 0 ? "Versions are equal" : diff > 0 ? "Version A is newer" : "Version B is newer";
    $("#sv-status", root).className = "status-line";
    $("#sv-status", root).innerHTML = `<strong>${result}</strong> Build metadata is ignored for precedence.`;
    $("#sv-cards", root).innerHTML = resultGrid([
      ["A parsed", `${a.major}.${a.minor}.${a.patch}${a.pre ? `-${a.pre}` : ""}`],
      ["B parsed", `${b.major}.${b.minor}.${b.patch}${b.pre ? `-${b.pre}` : ""}`],
      ["Difference", diff === 0 ? "Equal" : diff > 0 ? "A > B" : "B > A"]
    ]);
    setText("#sv-output", `${result}\n\nA: ${JSON.stringify(a, null, 2)}\nB: ${JSON.stringify(b, null, 2)}`, root);
  };
  $all("input", root).forEach((element) => element.addEventListener("input", run));
  run();
};

export default init;
