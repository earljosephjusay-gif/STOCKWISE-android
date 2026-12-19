import { icon } from "./icons.mjs";
import { art } from "./art.mjs";
import {
  stock,
  value,
  today,
  report,
  money,
  mul,
  fixed,
  recipeCost,
  check,
} from "./ledger.mjs";
import { event, backup, connect, decode } from "./storage.mjs";
import { esc, label, editor, field } from "./forms.mjs";
const $ = (s) => document.querySelector(s),
  dialog = $("dialog"),
  root = $("#root");
const btn = (a, t, k, cl = "", hint = "") =>
  `<button type="button" class="${cl}" data-a="${esc(a)}" ${hint ? 'aria-label="' + esc(hint) + '"' : ""}>${k ? icon(k, cl.includes("link") ? 16 : 19) : ""}${esc(t)}</button>`;
const qty = (q) =>
  Number((q / 1000).toFixed(3)).toLocaleString("en-US", {
    maximumFractionDigits: 3,
  });
let timeout;
window.notice = (t) => {
  let el = $("output");
  el.textContent = t;
  el.classList.add("show");
  clearTimeout(timeout);
  timeout = setTimeout(() => el.classList.remove("show"), 3500);
};
function modal(title, html) {
  dialog.innerHTML = `<div class="panelHead"><h2>${esc(title)}</h2>${btn("close", "", "x", "plain", "Close")}</div><div class="dialogBody">${html}</div>`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
function save(name, text) {
  if (window.Native) return Native.save(name, text);
  let a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([text], { type: "application/octet-stream" }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
const names = [
  "grocery-classic",
  "beverage-classic",
  "grocery-next",
  "beverage-next",
];
export async function start(config, screen, interact) {
  const { app, slug, edition, sector } = config,
    bev = sector === "beverage",
    next = edition === "next",
    browser = !window.Native;
  document.documentElement.style.setProperty("--accent", config.accent);
  document.title = "Stockwise · " + config.name;
  let db;
  try {
    db = await connect(app, []);
  } catch (err) {
    root.textContent = "Could not open local data. " + err.message;
    return;
  }
  let page = next ? "Register" : "Overview",
    home = page,
    hidden = false,
    c,
    pending,
    selectedItems = new Set(),
    from = "",
    to = "",
    filter = "",
    limit = 60;
  const nav = [
    ...(!next ? [["Overview", "layout-dashboard"]] : []),
    ["Inventory", "package"],
    ["Sales", "shopping-cart"],
    ["Purchases", "shopping-bag"],
    ["Recipes", "chef-hat"],
    ["Batches", "layers"],
    ["Suppliers", "truck"],
    ["Expenses", "wallet"],
    ["Reports", "chart-column"],
    ["History", "history"],
  ];
  const apps = `<button data-a="${browser ? "Apps" : "Settings"}" class="apps"><span class="mini">${icon(bev ? "coffee" : "shopping-basket", 20)}</span>${config.name}${icon(browser ? "chevrons-up-down" : "settings", 16)}</button>`;
  const form = (t, d) => editor(c, t, d);
  function go(p) {
    page = p;
    limit = 60;
    filter = "";
    selectedItems.clear();
    render();
    window.scrollTo(0, 0);
  }
  async function submit(e) {
    await db.commit([e]);
    if (e.type === "Sale") interact("clear", "", c);
    dialog.close();
    render();
    notice(e.type === "Delete" ? "Record deleted" : e.type + " saved");
  }
  function render() {
    const s = db.state,
      active = s.products.filter((p) => !p.archived),
      recipes = s.recipes.filter((r) => !r.archived),
      stamp = today(),
      threshold = today(+s.settings.days),
      low = active.filter((p) => stock(p, stamp) <= fixed(p.min, 3, true)),
      exp = (p) =>
        p.lots.filter((l) => l.q && l.expiry && l.expiry <= threshold),
      soon = active.filter((p) => exp(p).length);
    const fmt = new Intl.NumberFormat("en-PH", {
        style: "currency",
        currency: s.settings.currency,
      }),
      cash = (n) => fmt.format(n / 100);
    let body = "",
      action = "";
    const add = (k, n) =>
      (action = btn(k, n || "New " + k.toLowerCase(), "plus", "primary"));
    function row(a, title, sub, end = "", image = "", find = "") {
      return `<button class="row" data-a="${esc(a)}" data-find="${esc([title, sub, find].join(" ").toLowerCase())}">${image}<span class="grow">${esc(title)}<small>${esc(sub)}</small></span>${end}${icon("chevron-right", 16)}</button>`;
    }
    function transactions(list, compact = false) {
      return (
        list
          .map((h) => {
            let sale = h.type === "Sale",
              buy = h.type === "Purchase",
              image = `<span class="badge ${sale ? "green" : buy ? "blue" : h.type === "Expense" ? "red" : "purple"}">${icon(sale ? "arrow-up-right" : buy ? "arrow-down-left" : h.type === "Expense" ? "wallet" : "arrow-right-left", 20)}</span>`,
              note =
                h.reason ||
                h.supplier ||
                h.details.length +
                  " item" +
                  (h.details.length === 1 ? "" : "s"),
              when =
                h.date === stamp
                  ? "Today"
                  : h.date === today(-1)
                    ? "Yesterday"
                    : h.date,
              tm = new Date(h.at).toLocaleTimeString("en-US", {
                hour: "numeric",
                minute: "2-digit",
              });
            return `<button class="row tx" data-a="detail:${h.id}" data-find="${esc([h.type, note, h.date, ...h.moves.map((m) => m.name), ...h.details.map((m) => m.name)].join(" ").toLowerCase())}">${image}<span class="grow">${h.type}<small>${esc(note)}</small></span><span class="when">${when}<small>${tm}</small></span><span class="amount ${sale ? "positive" : ""}">${h.type === "Adjustment" || h.type === "Preparation" ? "—" : (sale ? "+" : "−") + cash(h.total)}</span></button>`;
          })
          .join("") || "<p>No transactions yet.</p>"
      );
    }
    const search = (content, placeholder = "Search", tools = "") =>
      `<div class="tools"><div class="search">${icon("search", 18)}<input aria-label="Search" id="search" value="${esc(filter)}" placeholder="${placeholder}"></div>${tools}</div><section class="panel list">${content || "<p>Nothing here yet. Add a record to start.</p>"}</section><p id="none" hidden>No matches found.</p>${btn("More", "Show more", null, "more")}`;
    let lists = {
      Inventory: active,
      "Low stock": low,
      "Expiring soon": soon,
      Alerts: [...new Set([...low, ...soon])],
      Archived: s.products.filter((p) => p.archived),
    };
    if (Object.hasOwn(lists, page)) {
      add("Product", bev ? "Add ingredient" : "Add product");
      if (selectedItems.size) action += btn("BulkDelete", `Delete selected (${selectedItems.size})`, "trash-2", "outline");
      body = search(
        lists[page]
          .map((p) => {
            let n = stock(p, stamp),
              info = exp(p)
                .map(
                  (l) =>
                    (l.expiry < stamp ? "Expired " : "Expires ") + l.expiry,
                )
                .join(" · ");
            return `<div class="item-select"><input type="checkbox" data-select="${esc(p.id)}" aria-label="Select ${esc(label(p))}" ${selectedItems.has(p.id) ? "checked" : ""}>${row(
              "stock:" + p.id,
              label(p),
              [p.sku, p.category, info].filter(Boolean).join(" · "),
              `<span class="pill ${low.includes(p) ? "red" : "green"}">${qty(n)} ${p.unit}</span>`,
              art(p),
              p.barcode + " " + p.brand,
            )}</div>`;
          })
          .join(""),
        "Name, SKU, category or barcode",
        ["Inventory", "Low stock", "Expiring soon", "Archived"]
          .map((k) =>
            btn(
              k,
              k === "Inventory" ? "All" : k,
              null,
              page === k ? "selected" : "",
            ),
          )
          .join(""),
      );
    } else if (page === "Suppliers" || page === "Recipes") {
      let rec = page === "Recipes",
        type = rec ? "Recipe" : "Supplier";
      add(type);
      let list = rec ? s.recipes : s.suppliers;
      body = search(
        list
          .map((x) => {
            let t = x.phone || x.email || "",
              end = "";
            if (x.archived) t = "Archived";
            else if (rec) {
              let cost = mul(recipeCost(s, x), 1000, fixed(x.yield));
              t =
                x.kind +
                " · Cost " +
                cash(cost) +
                (x.kind === "Prepared"
                  ? ""
                  : " · Gross profit " + cash(money(x.price) - cost));
              end = cash(money(x.price));
            }
            return row(
              "manage:" + x.id,
              label(x),
              t,
              end,
              rec ? art(x) : icon("truck"),
            );
          })
          .join(""),
      );
    } else if (
      ["Sales", "Purchases", "Expenses", "Batches", "History"].includes(page)
    ) {
      let type = page === "Batches" ? "Preparation" : page.slice(0, -1);
      if (page !== "History")
        add(type, page === "Batches" ? "Prepare batch" : undefined);
      body = search(
        transactions(
          s.history
            .filter((h) => page === "History" || h.type === type)
            .reverse(),
        ),
        "Search type, item or date",
      );
    } else if (page === "Reports" || page === "Movements") {
      action = btn("CSV", "Export stock CSV", "download", "primary");
      let moves = s.history
          .filter((h) => h.date >= from && (!to || h.date <= to))
          .reverse()
          .flatMap((h) => h.moves.map((m) => ({ ...m, h }))),
        r = report(s, from, to || "9999");
      let usage = new Map();
      for (let m of moves)
        if (m.q < 0 && ["Sale", "Preparation"].includes(m.h.type))
          usage.set(m.item, (usage.get(m.item) || 0) - m.q);
      body = `<div class="tools">${field("from", "From", from, "date")}${field("to", "Through", to, "date")}${btn("range", "Apply", null, "selected")}${btn("Reports", "Summary")}${btn("Movements", "Stock movements")}</div>`;
      if (page === "Reports")
        body += `<div class="columns"><section class="panel"><h2>Trading summary</h2>${Object.entries(
          r,
        )
          .map(
            ([k, n]) =>
              `<div class="row">${k}<b class="push">${cash(n)}</b></div>`,
          )
          .join(
            "",
          )}<div class="row">Current valuation<b class="push">${cash(active.reduce((n, p) => n + value(p), 0))}</b></div></section><section class="panel"><h2>Stock usage</h2>${
          [...usage]
            .map(([id, q]) => {
              let p = s.products.find((a) => a.id === id);
              return row(
                "stock:" + id,
                p?.name || moves.find((m) => m.item === id)?.name || "Removed item",
                "Sales & preparation",
                qty(q) + " " + p.unit,
              );
            })
            .join("") || "<p>No usage in range.</p>"
        }</section></div>`;
      else
        body += search(
          moves
            .map((m) =>
              row(
                "detail:" + m.h.id,
                m.name,
                m.h.type + " · " + m.h.date,
                qty(m.q) + " " + m.unit + " · " + cash(m.cost),
              ),
            )
            .join(""),
        );
    } else if (page === "Settings")
      body = `<section class="panel">${row("SettingsEdit", s.settings.name, config.name + " · " + s.settings.currency, "", icon("store"))}${row("Backup", "Export backup", "Unencrypted JSON · store privately", "", icon("download"))}${row("Restore", "Restore backup", "Replace data from this edition", "", icon("upload"))}${row("CSV", "Inventory CSV", "Export counts and valuation", "", icon("file-text"))}${row("Reset", "Reset workspace", "Remove this app's business records and start fresh", "", icon("rotate-ccw"))}</section><p>${app} · Local database · ${db.events.length} records</p>`;
    c = {
      config,
      s,
      active,
      recipes,
      low,
      soon,
      stamp,
      hidden,
      nav,
      apps,
      page,
      body,
      action,
      render,
      submit,
      post: async (batch) => {
        await db.commit(batch);
        render();
        notice("Counts saved");
      },
      form,
      modal,
      icon,
      btn,
      art,
      stock,
      value,
      qty,
      cash,
      money,
      esc,
      transactions,
    };
    root.innerHTML = screen(c);
    for (let box of root.querySelectorAll("[data-select]"))
      box.onchange = () => {
        if (box.checked) selectedItems.add(box.dataset.select);
        else selectedItems.delete(box.dataset.select);
        render();
      };
    document.body.classList.remove("open");
    if (next) {
      let cur = $("nav .selected");
      if (cur) $("nav").scrollLeft = Math.max(0, cur.offsetLeft - 160);
    }
    let input = $("#search");
    if (input) {
      if (page === "Register") input.value = filter;
      input.oninput = () => {
        filter = input.value;
        limit = 60;
        match();
      };
      match();
    }
  }
  function match() {
    let input = $("#search"),
      n = 0;
    for (let el of root.querySelectorAll("[data-find]"))
      el.hidden =
        !el.dataset.find.includes(input.value.trim().toLowerCase()) ||
        ++n > (page === "Register" ? Infinity : limit);
    if ($("#none")) $("#none").hidden = !!n || !input.value;
    if ($(".more")) $(".more").hidden = n <= limit;
  }
  window.restoreFile = async (raw) => {
    try {
      pending = await decode(app, raw);
      modal(
        "Replace local data?",
        `<p>${pending.length} validated records. Current data will be overwritten. Export a backup first.</p>${btn("Replace", "Replace data", "upload", "primary")}`,
      );
    } catch (err) {
      notice("Invalid backup: " + err.message);
    }
  };
  async function handle(a) {
    let [k, id] = a.split(":"),
      { s, cash, stamp } = c;
    if (k === "menu") {
      document.body.classList.toggle(innerWidth <= 850 ? "open" : "collapsed");
      return;
    }
    if (k === "More") {
      limit += 60;
      match();
      return;
    }
    if (k === "range") {
      let f = $("[name=from]").value,
        t = $("[name=to]").value;
      check(!t || f <= t, "Check date range");
      from = f;
      to = t;
      render();
      return;
    }
    if (k === "Replace") {
      await db.commit(pending, true);
      pending = null;
      interact("clear", "", c);
      dialog.close();
      go(home);
      if (!db.events.length) form("Settings", s.settings);
      return;
    }
    dialog.close();
    if (k === "close") return;
    if (interact(k, id, c)) return;
    if (k === "Apps") {
      modal(
        "Switch application",
        names
          .map(
            (n) =>
              `<a class="row" href="/workspace/${n}/index.html">${icon(n.startsWith("grocery") ? "shopping-basket" : "coffee")}${n
                .split("-")
                .map((v) => v[0].toUpperCase() + v.slice(1))
                .join(" ")}${n === slug ? icon("check") : ""}</a>`,
          )
          .join(""),
      );
      return;
    }
    if (k === "mask") {
      hidden = !hidden;
      render();
      return;
    }
    if (k === "New") {
      modal(
        "New transaction",
        [
          ["Sale", "Record sale", "shopping-cart"],
          ["Purchase", "Add purchase", "shopping-bag"],
          ["Adjustment", "Adjust stock", "sliders-horizontal"],
          ["Preparation", "Prepare batch", "layers"],
          ["Expense", "Log expense", "wallet"],
        ]
          .map(([a, t, i]) => btn(a, t, i, "row"))
          .join(""),
      );
      return;
    }
    if (k === "SettingsEdit") {
      form("Settings", s.settings);
      return;
    }
    if (k === "Backup") {
      let text = await backup(app, db.events);
      check(new Blob([text]).size <= 33554432, "Export exceeds 32 MB limit");
      save(slug + "-" + stamp + ".json", text);
      return;
    }
    if (k === "CSV") {
      let data = [
        [
          "Name",
          "Variant",
          "SKU",
          "Base unit",
          "On hand",
          "Available",
          "Min",
          "Value",
        ],
        ...c.active.map((p) => [
          p.name,
          p.variant,
          p.sku,
          p.unit,
          stock(p) / 1000,
          stock(p, stamp) / 1000,
          p.min,
          value(p) / 100,
        ]),
      ];
      save(
        slug + ".csv",
        data
          .map((r) =>
            r
              .map(
                (v) =>
                  '"' +
                  String(v ?? "")
                    .replace(/^\s*[=+@-]/, "'$&")
                    .replaceAll('"', '""') +
                  '"',
              )
              .join(","),
          )
          .join("\r\n"),
      );
      return;
    }
    if (k === "Reset") {
      pending = [];
      modal(
        "Clear this edition?",
        `<p>This removes all local records, including any changes you made.</p>${btn("Replace", "Clear records", "trash-2", "danger")}`,
      );
      return;
    }
    if (k === "Restore") {
      if (window.Native) Native.open();
      else {
        let f = document.createElement("input");
        f.type = "file";
        f.onchange = async () => {
          let file = f.files[0];
          if (file) {
            if (file.size > 33554432) return notice("File exceeds 32 MB");
            try {
              await restoreFile(await file.text());
            } catch {
              notice("File read failed");
            }
          }
        };
        f.click();
      }
      return;
    }
    if (k === "detail") {
      let h = s.history.find((x) => x.id === id);
      modal(
        h.type + " · " + h.date,
        `<p>${esc(h.reason || h.supplier)} ${esc(h.data.notes)}</p>${h.details.map((l) => `<div class="row"><span>${esc(l.name)} × ${esc(l.qty)} ${esc(l.recipe ? "" : l.unit)}<small>${l.price !== undefined ? "Price " + cash(l.price) : "Unit cost " + esc(l.cost)}${l.recipe ? " · Yield " + esc(l.recipe.yield) : ""}${l.addon?.replaceItem ? " · Substitution" : ""}</small></span><b class="push">${cash(l.total)}</b></div>`).join("")}<p>Discount ${cash(h.discount)} · Total ${cash(h.total)} · Cost ${cash(h.cogs)}</p><h3>Lot movements</h3>` +
          h.moves
            .map(
              (m) =>
                `<div class="row"><span>${esc(m.name)}<small>${esc(m.ref.slice(0, 8))} ${esc(m.expiry)}</small></span><b class="push">${qty(m.q)} ${m.unit}</b></div>`,
            )
            .join(""),
      );
      return;
    }
    if (k === "BulkDelete") {
      check(selectedItems.size > 0, "Select at least one item");
      modal(
        "Delete selected items?",
        `<p>${selectedItems.size} selected item(s) will be permanently removed only if every item has zero remaining stock and no recipe references. If any item cannot be safely deleted, the entire operation is cancelled.</p>${btn("ConfirmBulkDelete", "Delete selected permanently", "trash-2", "danger")}`,
      );
      return;
    }
    if (k === "ConfirmBulkDelete") {
      let ids = [...selectedItems];
      check(ids.length > 0, "Select at least one item");
      await db.commit(ids.map((target) => event("Delete", { entity: "Product", target })));
      selectedItems.clear();
      render();
      notice(ids.length + " item(s) deleted");
      return;
    }
    if (k === "delete") {
      let [entity, target] = id.split("|");
      check(["Product", "Recipe", "Supplier"].includes(entity), "Unsupported record type");
      let list = entity === "Product" ? s.products : entity === "Recipe" ? s.recipes : s.suppliers;
      let record = list.find((x) => x.id === target);
      check(record, "Record no longer exists");
      let blocked = entity === "Product" && stock(record) > 0;
      let referenced = entity === "Product" && s.recipes.some((r) =>
        r.lines.some((line) => line.item === target) || r.output === target || r.replaceItem === target
      );
      modal(
        "Delete " + entity.toLowerCase() + "?",
        `<p>${esc(record.name)} will be removed from the current ${entity.toLowerCase()} list. Historical transactions retain their saved descriptions and values.</p>${blocked ? "<p>This item still has stock. Record an adjustment or sale until its remaining stock is zero before deleting it.</p>" : ""}${referenced ? "<p>One or more recipes still reference this item. Remove or update those recipes first.</p>" : ""}${btn("confirm-delete:" + entity + "|" + target, "Delete permanently", "trash-2", "danger", "Confirm permanent deletion")}`,
      );
      let confirm = dialog.querySelector('[data-a^="confirm-delete:"]');
      if (blocked || referenced) confirm.disabled = true;
      return;
    }
    if (k === "confirm-delete") {
      let [entity, target] = id.split("|");
      await submit(event("Delete", { entity, target }));
      return;
    }
    if (["manage", "stock", "edit", "archive", "adjust"].includes(k)) {
      let p =
          s.products.find((a) => a.id === id) ||
          s.recipes.find((a) => a.id === id) ||
          s.suppliers.find((a) => a.id === id),
        type = p.lots ? "Product" : p.kind ? "Recipe" : "Supplier";
      if (k === "edit") {
        form(type, p);
        return;
      }
      if (k === "adjust") {
        form("Adjustment", { item: id });
        return;
      }
      if (k === "archive") {
        let { lots, ...d } = p;
        await submit(event(type, { ...d, archived: !p.archived }));
        return;
      }
      let info = p.lots
        ? `<p>${qty(stock(p, stamp))} available · ${qty(stock(p))} ${p.unit} on hand · ${cash(value(p))}</p><h3>Lots</h3>` +
          p.lots
            .filter((l) => l.q)
            .map((l) =>
              row(
                "detail:" + l.ref,
                l.date,
                l.expiry ? "Expiry " + l.expiry : "No expiry",
                qty(l.q) + " " + p.unit,
              ),
            )
            .join("")
        : p.kind
          ? p.lines
              .map(
                (l) =>
                  `<p>${esc(s.products.find((a) => a.id === l.item).name)} · ${esc(l.qty)} ${esc(l.unit)}</p>`,
              )
              .join("")
          : `<p>${esc(p.phone)} ${esc(p.email)}</p>`;
      modal(
        label(p),
        info +
          `<p>${esc(p.notes)}</p><div class="tools">${p.archived ? "" : btn("edit:" + id, "Edit", "pencil", "primary") + (p.lots ? btn("adjust:" + id, "Adjust", "sliders-horizontal") : "")}${btn("archive:" + id, p.archived ? "Reactivate" : "Archive", "archive")}${btn("delete:" + type + "|" + id, "Delete", "trash-2", "outline")}</div>`,
      );
      return;
    }
    if (
      [
        "Product",
        "Recipe",
        "Sale",
        "Purchase",
        "Supplier",
        "Adjustment",
        "Expense",
        "Preparation",
      ].includes(k)
    ) {
      form(k);
      return;
    }
    go(k);
  }
  document.onclick = (e) => {
    let a = e.target.closest("[data-a]")?.dataset.a;
    if (a) handle(a).catch((err) => notice(err.message));
  };
  window.backAction = () => {
    if (dialog.open) dialog.close();
    else if (document.body.classList.contains("open"))
      document.body.classList.remove("open");
    else if (page !== home) go(home);
    else return false;
    return true;
  };
  render();
  if (!db.events.length) form("Settings", db.state.settings);
}
