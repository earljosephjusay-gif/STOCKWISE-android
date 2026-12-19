import { field, esc, label } from "./forms.mjs";
import { event } from "./storage.mjs";
import { fixed, stock, check } from "./ledger.mjs";
export const station = "Stocktake";
export function view(c) {
  return `<section class="panel"><h2>Count inventory</h2><p>Count all units, including expired lots. Leave unchanged items blank. Reductions use earliest expiry first.</p><form id="count">${c.active.map((p) => `<div class="row">${c.art(p)}<span class="grow">${esc(label(p))}<small>On hand: ${c.qty(stock(p))} ${p.unit}</small></span>${field(p.id, "Count (" + p.unit + ")", "", "decimal")}</div>`).join("") || "<p>Create a product first.</p>"}${c.active.length ? '<button class="primary">Post counts</button>' : ""}</form></section>`;
}
export function bind(c) {
  let form = document.querySelector("#count");
  form.onsubmit = async (e) => {
    e.preventDefault();
    try {
      let batch = [];
      for (let p of c.active) {
        let qty = form.elements.namedItem(p.id).value;
        if (qty && fixed(qty, 3, true) !== stock(p))
          batch.push(
            event("Adjustment", { reason: "Stocktake", qty, item: p.id }),
          );
      }
      check(batch.length, "No quantities changed");
      await c.post(batch);
    } catch (e) {
      window.notice(e.message);
    }
  };
}
