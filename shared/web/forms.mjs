import {
  units,
  reasons,
  today,
  money,
  mul,
  fixed,
  factor,
  convert,
  stock,
  check,
} from "./ledger.mjs";
import { event } from "./storage.mjs";
export const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (a) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        a
      ],
  );
export const label = (p) =>
  [p.name, p.variant, p.size].filter(Boolean).join(" · ");
export function field(k, title, v = "", type = "text", extra = "") {
  return `<label>${esc(title)}<input name="${k}" value="${esc(v)}" type="${type === "decimal" ? "number" : type}" ${type === "decimal" ? 'min="0" step="any" inputmode="decimal"' : 'maxlength="500"'} ${extra}></label>`;
}
export function select(k, title, options, v = "") {
  return `<label>${esc(title)}<select name="${k}">${options
    .map((o) => {
      let [key, t] = Array.isArray(o) ? o : [o, o];
      return `<option value="${esc(key)}" ${key === v ? "selected" : ""}>${esc(t)}</option>`;
    })
    .join("")}</select></label>`;
}
export function editor(c, type, data = {}) {
  let { active, s, recipes, btn, config, modal, cash, submit } = c,
    product = type === "Product",
    recipe = type === "Recipe",
    sale = type === "Sale",
    prep = type === "Preparation",
    buy = type === "Purchase",
    multi = recipe || sale || prep || buy,
    bev = config.sector === "beverage";
  const f = (k, t, v = "", tp = "text", attr = "") =>
      field(k, t, data[k] ?? v, tp, attr),
    n = (k, t, v = "0") => f(k, t, v, "decimal", "required"),
    sel = (k, t, a) => select(k, t, a, data[k]);
  let items = active.map((p) => [p.id, label(p)]),
    servings = recipes
      .filter((x) => x.kind === "Serving")
      .map((x) => [x.id, label(x)]),
    extras = recipes
      .filter((x) => x.kind === "Add-on")
      .map((x) => [x.id, label(x)]);
  if (sale) items = bev ? [...servings, ...items] : [...items, ...servings];
  if (prep)
    items = recipes
      .filter((r) => r.kind === "Prepared")
      .map((x) => [x.id, label(x)]);
  let name = f(
      "name",
      type === "Settings"
        ? "Store name"
        : type === "Expense"
          ? "Expense description"
          : "Name",
      "",
      "text",
      "required",
    ),
    note = f(
      "notes",
      product ? "Description" : recipe ? "Preparation notes" : "Notes",
    );
  let fields = "";
  if (product)
    fields =
      name +
      f("variant", "Variant") +
      f("category", "Category") +
      f("brand", "Brand") +
      f("sku", "SKU") +
      f("barcode", "Barcode") +
      sel("unit", "Stock / selling unit", units) +
      sel("pack", "Purchase unit", units) +
      n("ratio", "Base units per pack / box", "1") +
      n("min", "Minimum stock") +
      n("cost", "Cost per base unit") +
      n("price", "Selling price") +
      note +
      "<small>Stock starts at zero. Record a purchase or adjustment to add a lot. Metric conversions are automatic.</small>";
  else if (recipe)
    fields =
      name +
      sel("kind", "Recipe type", ["Serving", "Add-on", "Prepared"]) +
      f("size", "Size / option") +
      n("yield", "Yield (servings or output units)", "1") +
      n("price", "Price per serving") +
      sel("replaceItem", "Replace ingredient", [
        ["", "None (extra only)"],
        ...items,
      ]) +
      sel(
        "output",
        "Prepared output",
        active.map((p) => [p.id, label(p) + " · " + p.unit]),
      ) +
      note;
  else if (type === "Supplier")
    fields =
      name +
      f("phone", "Phone", "", "tel") +
      f("email", "Email", "", "email") +
      note;
  else if (type === "Settings")
    fields =
      name +
      sel("currency", "Currency", ["PHP", "USD", "GBP", "EUR", "INR"]) +
      n("days", "Expiry warning (days)", "7") +
      "<small>Currency changes display only, not amounts.</small>";
  else {
    fields = field(
      "date",
      "Transaction date",
      today(),
      "date",
      `required max="${today()}"`,
    );
    if (type === "Expense") fields += name + n("amount", "Amount") + note;
    if (buy)
      fields += sel("supplier", "Supplier", [
        ["", "No supplier"],
        ...s.suppliers.filter((x) => !x.archived).map((x) => [x.id, x.name]),
      ]);
    if (sale) fields += n("discount", "Discount amount");
    if (type === "Adjustment")
      fields +=
        sel(
          "item",
          "Stock item",
          active.map((p) => [
            p.id,
            label(p) + " · " + stock(p) / 1000 + " " + p.unit,
          ]),
        ) +
        sel("reason", "Reason", reasons) +
        n("qty", "Quantity (base units)", "1") +
        f("expiry", "New lot expiry", "", "date") +
        note +
        "<small>Stocktake sets the final count. Other reasons add or subtract the entered quantity.</small>";
  }
  if ((multi || type === "Adjustment") && !items.length) {
    modal(
      type,
      `<p>${prep ? "Create a Prepared recipe with an output item first." : "Add a stock item first."}</p>${btn(prep ? "Recipe" : "Product", prep ? "New recipe" : "New item", "plus", "primary")}`,
    );
    return;
  }
  let title = product ? (bev ? "ingredient" : "product") : type.toLowerCase();
  modal(
    (data.id || type === "Settings" ? "Edit " : "New ") + title,
    `<form><div class="fields">${fields}</div>${multi ? `<h3>${recipe ? "Ingredients" : prep ? "Batch output" : "Line items"}</h3><div id="lines"></div>${prep ? "" : btn("more", "Add line", "plus", "outline")}<strong id="total"></strong>` : ""}<p class="error" role="alert"></p><div class="submit">${btn("close", "Cancel")}<button class="primary" type="submit">Save ${esc(title)}</button></div></form>`,
  );
  const form = document.querySelector("dialog form"),
    get = (k) => form.elements.namedItem(k),
    rows = () => [...form.querySelectorAll("fieldset")];
  if (product) {
    if (data.id) get("unit").disabled = true;
    else if (bev) {
      get("unit").value = "g";
      get("pack").value = "g";
    }
    get("unit").onchange = () => (get("pack").value = get("unit").value);
  }
  function update() {
    if (recipe) {
      get("output").parentElement.hidden = get("kind").value !== "Prepared";
      get("replaceItem").parentElement.hidden = get("kind").value !== "Add-on";
    }
    if (product)
      get("ratio").parentElement.hidden =
        !["pack", "box", "carton"].includes(get("pack").value) ||
        get("pack").value === get("unit").value;
    if (!multi) return;
    let t = form.querySelector("#total");
    try {
      let sum = 0;
      for (let row of rows()) {
        let item = row.elements.namedItem("item"),
          { qty, unit, addon, cost } = row.elements,
          p = [...active, ...recipes].find((x) => x.id === item.value);
        let rate = buy
          ? money(cost.value)
          : p.kind
            ? money(p.price)
            : mul(money(recipe ? p.cost : p.price), factor(p, unit.value));
        if (addon?.value && p.kind)
          rate += money(recipes.find((x) => x.id === addon.value).price);
        sum +=
          !buy && !p.kind
            ? mul(
                money(recipe ? p.cost : p.price),
                convert(p, unit.value, qty.value),
              )
            : mul(rate, fixed(qty.value));
      }
      t.textContent = prep
        ? ""
        : recipe
          ? "Estimated cost per unit: " +
            cash(mul(sum, 1000, fixed(get("yield").value)))
          : "Total: " + cash(sum - (sale ? money(get("discount").value) : 0));
    } catch {
      t.textContent = "Check quantities and amounts.";
    }
  }
  function add(l = {}) {
    let row = document.createElement("fieldset");
    row.innerHTML =
      select("item", prep ? "Recipe" : "Item", items, l.item) +
      field(
        "qty",
        prep ? "Output quantity" : "Quantity",
        l.qty || "1",
        "decimal",
        "required",
      ) +
      select("unit", "Unit", units, l.unit) +
      (sale
        ? select("addon", "Add-on", [["", "None"], ...extras], l.addon)
        : "") +
      (buy
        ? field("cost", "Unit cost", l.cost || 0, "decimal", "required")
        : "") +
      (buy || prep ? field("expiry", "Expiry", l.expiry, "date") : "") +
      (prep ? "" : btn("remove", "", "trash-2", "plain", "Remove line"));
    form.querySelector("#lines").append(row);
    let item = row.elements.namedItem("item"),
      { unit, cost, addon } = row.elements;
    function refresh(initial = false) {
      let p = [...active, ...recipes].find((x) => x.id === item.value);
      unit.parentElement.hidden = !!p.kind;
      if (addon) {
        addon.parentElement.hidden = !p.kind;
        for (let opt of addon.options) {
          let skip = recipes.find((a) => a.id === opt.value)?.replaceItem;
          opt.disabled = !!skip && !p.lines?.some((l) => l.item === skip);
        }
        if (!p.kind || addon.selectedOptions[0]?.disabled) addon.value = "";
      }
      if (!p.kind) {
        for (let o of unit.options)
          try {
            factor(p, o.value);
            o.disabled = false;
          } catch {
            o.disabled = true;
          }
        unit.value = (initial && l.unit) || (buy ? p.pack : p.unit);
        if (cost) {
          unit.onchange = () => {
            cost.value = mul(money(p.cost), factor(p, unit.value)) / 100;
            update();
          };
          unit.onchange();
        }
      } else unit.value = "pcs";
      update();
    }
    item.onchange = () => refresh();
    refresh(true);
    let remove = row.querySelector("button");
    if (remove)
      remove.onclick = (e) => {
        e.stopPropagation();
        row.remove();
        update();
      };
  }
  if (multi) {
    (data.lines || [{}]).forEach(add);
    let more = form.querySelector("[data-a=more]");
    if (more)
      more.onclick = (e) => {
        e.stopPropagation();
        add();
      };
  }
  form.oninput = update;
  form.onchange = update;
  update();
  let saving = false;
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    saving = true;
    let submitBtn = form.querySelector("[type=submit]");
    submitBtn.disabled = true;
    try {
      let d = {};
      for (let el of form.querySelectorAll(".fields input,.fields select"))
        d[el.name] = el.value.trim();
      if (data.id) d.id = data.id;
      if (multi)
        d.lines = rows().map((row) =>
          Object.fromEntries(
            [...row.querySelectorAll("input,select")].map((el) => [
              el.name,
              el.value,
            ]),
          ),
        );
      let date = d.date || today();
      delete d.date;
      check(!multi || d.lines.length, "Add a line");
      await submit(event(type, d, date));
    } catch (err) {
      form.querySelector(".error").textContent = err.message;
      saving = false;
      submitBtn.disabled = false;
    }
  };
}
