import { station, view, bind } from "./station.mjs";
let basket = [],
  mode = "All";
export function screen(c) {
  let {
    page,
    body,
    nav,
    icon: i,
    btn: b,
    s,
    active,
    config: g,
    recipes,
    esc,
    art,
    stock,
    stamp,
    qty,
    cash,
    apps,
  } = c;
  let stockList = active.map((p) => ({
      ...p,
      stock: qty(stock(p, stamp)) + " " + p.unit,
    })),
    menu = recipes.filter((r) => r.kind === "Serving"),
    drink = g.sector === "beverage";
  let items = drink ? [...menu, ...stockList] : [...stockList, ...menu];
  if (page === station) {
    body = view(c);
    queueMicrotask(() => bind(c));
  }
  let register = `<div class="register"><div><div class="tools"><input id="search" placeholder="Find by name or SKU" aria-label="Search register">${["All", "Serving", "Stock"].map((t) => b("mode:" + t, t, null, mode === t ? "primary" : "")).join("")}</div><div class="tiles">${
    items
      .filter((p) => mode === "All" || (mode === "Serving") === !!p.kind)
      .map(
        (p) =>
          `<button data-find="${esc([p.name, p.sku, p.barcode, p.variant, p.size].join(" ").toLowerCase())}" data-a="queue:${p.id}">${art(p)}<strong>${esc(p.name)} ${esc(p.variant || p.size || "")}</strong><small>${p.stock || "Made to order"}</small>${cash(c.money(p.price))}</button>`,
      )
      .join("") || "<p>Add inventory or a serving recipe to start.</p>"
  }</div></div><section class="panel cart"><h2>Current order</h2>${basket.map((l, j) => `<div class="row"><span class="grow">${esc(l.label)}<small>${cash(l.price * l.qty)}</small></span>${b("dec:" + j, "", "minus", "plain", "Remove one")}${l.qty}${b("inc:" + j, "", "plus", "plain", "Add one")}</div>`).join("") || "<p>Tap items to add them here.</p>"}${basket.length ? b("checkout", "Review · " + cash(basket.reduce((n, l) => n + l.price * l.qty, 0)), "shopping-cart", "primary") : ""}</section></div>`;
  return `<main class="next"><header><div class="brand"><img src="brand.svg" alt="">Stockwise</div>${apps}<div class="push"></div>${b("Alerts", "", "bell", "plain", "View alerts")}${b("Settings", "", "settings", "plain", "Settings")}</header><nav>${[["Register", "grid-2x2"], [station, "clipboard-list"], ...nav].map(([n, k]) => b(n, n, k, page === n ? "selected" : "")).join("")}</nav><article><div class="title"><h1>${esc(page)}</h1>${page === "Register" ? b("Product", drink ? "New ingredient" : "New product", "plus", "primary") : c.action}</div>${page === "Register" ? register : body}</article></main>`;
}
export function interact(k, id, c) {
  let { s, render, modal, btn: b, esc } = c;
  if (k === "mode") mode = id;
  else if (k === "queue" || k === "extra") {
    let [item, addon] = id.split("|"),
      p = [...s.products, ...s.recipes].find((x) => x.id === item),
      options = s.recipes.filter(
        (r) =>
          r.kind === "Add-on" &&
          !r.archived &&
          (!r.replaceItem || p.lines?.some((l) => l.item === r.replaceItem)),
      );
    if (k === "queue" && p.kind && options.length) {
      modal(
        "Customize",
        b("extra:" + item, "Standard") +
          options.map((a) => b("extra:" + item + "|" + a.id, a.name)).join(""),
      );
      return true;
    }
    let l = basket.find((a) => a.item === item && a.addon === (addon || "")),
      a = options.find((x) => x.id === addon);
    if (l) l.qty++;
    else
      basket.push({
        item,
        qty: 1,
        addon: addon || "",
        unit: p.unit || "",
        label:
          p.name +
          " " +
          (p.size || p.variant || "") +
          (a ? " + " + a.name : ""),
        price: c.money(p.price) + c.money(a?.price || 0),
      });
  } else if (k === "inc") basket[id].qty++;
  else if (k === "dec") {
    if (!--basket[id].qty) basket.splice(id, 1);
  } else if (k === "checkout") {
    c.form("Sale", { lines: basket });
    return true;
  } else if (k === "clear") {
    basket = [];
    return true;
  } else return false;
  render();
  return true;
}
