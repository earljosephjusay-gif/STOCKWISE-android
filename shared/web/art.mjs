import { icon } from "./icons.mjs";
export function art(p) {
  let s = p.name.toLowerCase(),
    blue = s.includes("milk"),
    juice = s.includes("juice") || s.includes("syrup"),
    bread = s.includes("bread"),
    egg = s.includes("egg"),
    rice = s.includes("rice") || s.includes("beans") || s.includes("powder");
  let color = blue
    ? "#418ee2"
    : juice
      ? "#ed8b24"
      : bread
        ? "#d48a32"
        : egg
          ? "#ac7249"
          : rice
            ? "#5e9953"
            : "var(--accent)";
  let path =
    blue || juice
      ? `<path fill="${color}" d="M10 13 16 5V2H31V6L36 14V40L26 44 10 40Z"/><path fill="#fff" d="M10 14 26 16V38L10 35Z"/><path fill="#fff" opacity=".7" d="m16 6 15 1-5 8-16-2z"/><path opacity=".14" d="M26 16 36 13V40L26 44Z"/><circle cx="18" cy="25" r="6" fill="${color}"/><path d="M15 31Q20 29 25 33" fill="none" stroke="${color}"/>`
      : bread
        ? `<path fill="#b96322" d="M6 30Q0 14 20 10Q38 6 43 22L42 34 19 42 6 38Z"/><path fill="#edaa43" d="M5 30Q-2 17 19 9Q34 4 43 21L24 31Z"/><path stroke="#ffe1a0" stroke-width="3" d="M14 12Q22 10 26 19M22 9Q29 8 34 16" fill="none"/><path fill="#ffdf94" d="M7 37V29C-2 15 23 12 24 27L21 30V40Z"/>`
        : egg
          ? `<path fill="#ad9371" d="m3 25 24-9 18 10-3 10-22 8-15-8Z"/>${[
              [12, 19],
              [24, 15],
              [35, 21],
              [22, 26],
            ]
              .map(
                ([x, y], i) =>
                  `<ellipse cx="${x}" cy="${y}" rx="7" ry="10" fill="${["#da9355", "#f7c894", "#fbefe1", "#efac70"][i]}"/>`,
              )
              .join(
                "",
              )}<path fill="#caba9b" d="M3 26 20 33 45 26 42 36 20 44 5 36Z"/>`
          : rice
            ? `<path fill="#d5b283" d="M14 10 10 3H37L33 11Q44 29 39 42Q23 46 8 42Q4 30 14 10"/><path fill="${color}" d="M11 17H36L40 35H8ZM12 8H35V12H12Z"/><circle cx="24" cy="26" r="7" fill="#fff5d8"/><path stroke="#488458" d="m24 31 0-10m0 6-4-3m4 1 4-3"/>`
            : "";
  return `<span class="art" style="color:${color}">${path ? `<svg viewBox="0 0 48 48" width="32" height="32">${path}</svg>` : icon(/coffee|tea|latte/.test(s) ? "coffee" : /apple|banana/.test(s) ? "apple" : "package")}</span>`;
}
