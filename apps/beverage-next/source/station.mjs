import { select, field, label, esc } from "./forms.mjs";
import { fixed, requirement, stock, money, mul, check } from "./ledger.mjs";
export const station = "Prep planner";
export function view(c) {
  let options = c.recipes.filter((r) => r.kind !== "Add-on");
  if (!options.length)
    return "<p>Add a serving or prepared recipe to plan a run.</p>";
  return `<div class="tools" id="plan">${select(
    "recipe",
    "Recipe",
    options.map((r) => [r.id, label(r)]),
  )}${field("quantity", "Output / servings", "1", "decimal")}</div><div class="panel" id="need"></div>`;
}
export function bind(c) {
  let t = document.querySelector("#plan");
  if (!t) return;
  let need = document.querySelector("#need");
  t.oninput = () => {
    try {
      let r = c.recipes.find((r) => r.id === t.querySelector("select").value),
        qty = t.querySelector("input").value,
        n = fixed(qty),
        req = new Map(),
        cost = 0,
        ok = true;
      for (let l of r.lines) {
        let p = c.active.find((p) => p.id === l.item);
        req.set(p, (req.get(p) || 0) + requirement(p, l, n, fixed(r.yield)));
      }
      let html = "";
      for (let [p, q] of req) {
        let delta = stock(p, c.stamp) - q;
        cost += mul(q, money(p.cost));
        if (delta < 0) ok = false;
        html += `<div class="row">${c.art(p)}<span class="grow">${esc(label(p))}<small>Needs ${c.qty(q)} ${p.unit}</small></span><span class="pill ${delta < 0 ? "red" : "green"}">${c.qty(Math.abs(delta))} ${p.unit} ${delta < 0 ? "short" : "left"}</span></div>`;
      }
      need.innerHTML = `<h2>Estimated cost: ${c.cash(cost)}</h2>${html}<p>${ok ? '<button class="primary">Review ' + (r.kind === "Prepared" ? "batch" : "sale") + "</button>" : "Purchase missing ingredients before proceeding."}</p>`;
      if (ok)
        need.querySelector("button").onclick = () =>
          c.form(r.kind === "Prepared" ? "Preparation" : "Sale", {
            lines: [{ item: r.id, qty }],
          });
    } catch (err) {
      need.textContent = err.message;
    }
  };
  t.oninput();
}
