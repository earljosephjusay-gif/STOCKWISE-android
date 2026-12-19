export function screen(c) {
  let {
    s,
    page,
    body,
    icon: i,
    btn: b,
    nav,
    config: g,
    cash,
    stock,
    value,
    active,
    low,
    soon,
    transactions,
    art,
    esc,
    qty,
    hidden,
    stamp,
    apps,
  } = c;
  let dashboard = page === "Overview",
    total = active.reduce((n, p) => n + value(p), 0);
  let stat = (key, label, count, ico, cl) =>
    `<button class="stat" data-a="${key}"><span class="badge ${cl}">${i(ico, 21)}</span><span>${label}<strong>${count}</strong></span></button>`;
  let home = `<section class="hero ${g.sector}"><div class="heroText"><div class="valueLabel">Total inventory value ${b("mask", "", hidden ? "eye-off" : "eye", "plain", "Toggle inventory value")}</div><div class="value">${hidden ? "••••••" : cash(total)}</div><div class="stats">${stat("Inventory", "Total " + g.noun.toLowerCase(), active.length, "package", "green")}${stat("Low stock", "Low stock", low.length, "triangle-alert", "amber")}${stat("Expiring soon", "Expiring soon", soon.length, "clock-3", "red")}</div></div><img alt="" src="${g.sector}.png"></section>
 <div class="quick">${[
   [
     "Product",
     "Add " + (g.sector === "grocery" ? "product" : "ingredient"),
     "package-plus",
     "green",
   ],
   ["Sale", "Record sale", "shopping-cart", "blue"],
   ["Purchase", "Add purchase", "shopping-bag", "purple"],
   ["Adjustment", "Adjust stock", "sliders-horizontal", "amber"],
 ]
   .map(
     ([k, l, ico, cl]) =>
       `<button data-a="${k}"><span class="badge ${cl}">${i(ico)}</span>${l}</button>`,
   )
   .join("")}</div>
 <div class="columns"><section class="panel"><div class="panelHead"><h2>Recent transactions</h2>${b("History", "View all", "arrow-right", "link reverse")}</div>${transactions(s.history.slice(-5).reverse(), true)}</section>
 <section class="panel"><div class="panelHead"><h2>Low stock ${low.length ? `<small class="pill amber">${low.length}</small>` : ""}</h2>${b("Low stock", "View all", "arrow-right", "link reverse")}</div>${
   low
     .slice(0, 5)
     .map(
       (p) =>
         `<button class="row alert" data-a="stock:${p.id}">${art(p)}<span class="grow">${esc(p.name)}<small>Min: ${esc(p.min)} ${p.unit}</small></span><span class="pill red">${qty(stock(p, stamp))} ${p.unit} left</span></button>`,
     )
     .join("") || "<p>All active items above minimum.</p>"
 }</section></div>`;
  return `<div class="layout"><div class="shade" data-a="menu"></div><aside><div class="brand"><img src="brand.svg" alt="">Stockwise</div>${apps}<nav>${nav.map(([n, ic], j) => ([0, 6, 8].includes(j) ? `<h4>${j === 0 ? "Workspace" : j === 6 ? "Management" : "Insights"}</h4>` : "") + b(n, n, ic, page === n ? "selected" : "")).join("")}</nav><div class="foot">${b("Settings", "Settings", "settings", page === "Settings" ? "selected" : "")}<div class="offline"><span></span>Offline ready</div></div></aside>
 <main><header>${b("menu", "", "panel-left", "plain", "Toggle sidebar")}<span class="divider"></span><span class="crumb">Workspace ${i("chevron-right", 15)}</span><b>${esc(page)}</b><div class="push"></div>${b("Alerts", "", "bell", "plain bell " + (low.length + soon.length ? "dot" : ""), "Alerts")}<button data-a="Settings" class="avatar" aria-label="Store settings">${esc(
   s.settings.name
     .split(" ")
     .map((x) => x[0])
     .join("")
     .slice(0, 2)
     .toUpperCase(),
 )}</button></header>
 <article><div class="title"><div><h1>${esc(page)}</h1>${dashboard ? `<div class="date">${new Date().toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })}</div>` : ""}</div>${dashboard ? `<button class="primary" data-a="New">${i("plus")} New transaction ${i("chevron-down", 17)}</button>` : c.action}</div>${dashboard ? home : body}</article></main></div>`;
}
export function interact() {
  return false;
}
