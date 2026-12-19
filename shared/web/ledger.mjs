export const units = ["pcs", "pack", "box", "carton", "kg", "g", "L", "ml"],
  reasons = [
    "Stocktake",
    "Damage",
    "Waste",
    "Customer return",
    "Supplier return",
    "Correction +",
    "Correction −",
  ];
export function check(ok, msg = "Invalid record") {
  if (!ok) throw Error(msg);
}
export function int(n) {
  check(Number.isSafeInteger(n) && Math.abs(n) < 1e14, "Value out of range");
  return n;
}
export function fixed(value, d = 3, zero = false) {
  let s = String(value).trim();
  check(
    !d ? /^\d+$/.test(s) : new RegExp("^\\d+(\\.\\d{1," + d + "})?$").test(s),
    "Use positive numbers with up to " + d + " decimal places",
  );
  let [a, b = ""] = s.split(".");
  let n = int(Number(a + b.padEnd(d, "0")));
  check(zero || n > 0, "Quantity must be positive");
  return n;
}
export const money = (n) => fixed(n, 2, true);
export function mul(a, b, c = 1000) {
  check(c > 0);
  return int(
    Number((BigInt(a) * BigInt(b) + BigInt(Math.floor(c / 2))) / BigInt(c)),
  );
}
export function day(s) {
  check(
    /^\d{4}-\d\d-\d\d$/.test(s) && new Date(s).toISOString().slice(0, 10) === s,
    "Invalid date",
  );
  return s;
}
export function today(offset = 0) {
  let d = new Date();
  d.setDate(d.getDate() + offset);
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
export function factor(p, u) {
  check(units.includes(u) && units.includes(p.unit), "Unknown unit");
  if (u === p.unit) return 1000;
  if (["box", "carton", "pack"].includes(u) && p.pack === u)
    return fixed(p.ratio);
  if ((p.unit === "g" && u === "kg") || (p.unit === "ml" && u === "L"))
    return 1000000;
  if ((p.unit === "kg" && u === "g") || (p.unit === "L" && u === "ml"))
    return 1;
  throw Error("Incompatible units for " + p.name);
}
export function convert(p, u, q) {
  let n = fixed(q),
    f = factor(p, u);
  check((BigInt(n) * BigInt(f)) % 1000n === 0n, "Below stock precision");
  return mul(n, f);
}
export const stock = (p, date = "") =>
    p.lots.reduce((n, l) => n + (!l.expiry || l.expiry >= date ? l.q : 0), 0),
  value = (p) => p.lots.reduce((n, l) => n + l.cost, 0);
export const empty = () => ({
  products: [],
  recipes: [],
  suppliers: [],
  history: [],
  settings: { name: "My Store", days: "7", currency: "PHP" },
  ids: new Set(),
});
const find = (a, id) => {
  let x = a.find((i) => i.id === id);
  check(x && !x.archived, "Missing or archived item");
  return x;
};
function text(s) {
  check(
    typeof s === "string" && s.trim() && s.length <= 500,
    "Enter a valid name or description",
  );
  return s.trim();
}
function group(lines) {
  check(
    Array.isArray(lines) && lines.length && lines.length <= 200,
    "Add at least one line",
  );
  return lines;
}
export function requirement(p, l, count, yieldQty) {
  let q = convert(p, l.unit, l.qty);
  check(
    (BigInt(q) * BigInt(count)) % BigInt(yieldQty) === 0n,
    "Recipe needs finer precision. Use a smaller base unit.",
  );
  return mul(q, count, yieldQty);
}
export const recipeCost = (s, r) =>
  r.lines.reduce((sum, l) => {
    let p = find(s.products, l.item);
    return sum + mul(convert(p, l.unit, l.qty), money(p.cost));
  }, 0);
export function apply(s, e) {
  const { id, type, date, at, data: d } = e;
  check(
    typeof id === "string" &&
      /^[a-zA-Z0-9_-]{1,80}$/.test(id) &&
      !s.ids.has(id),
    "Duplicate or invalid transaction",
  );
  check(
    typeof date === "string" &&
      typeof type === "string" &&
      d &&
      typeof d === "object" &&
      !Array.isArray(d),
  );
  day(date);
  let posted = day(e.posted || date);
  check(posted >= date);
  check(Number.isSafeInteger(at) && date <= today(), "Invalid or future date");
  s.ids.add(id);
  for (let [k, v] of Object.entries(d)) {
    if (k === "lines") {
      for (let line of group(v))
        check(
          Object.values(line).every(
            (x) => typeof x === "string" || typeof x === "number",
          ),
        );
    } else check(["string", "number", "boolean"].includes(typeof v));
  }
  if (type === "Supplier") check(!d.lots && !d.kind);
  if (type === "Delete") {
    check(["Product", "Recipe", "Supplier"].includes(d.entity), "Unsupported record type");
    check(typeof d.target === "string" && d.target.length > 0, "Missing record ID");
    let list = d.entity === "Product" ? s.products : d.entity === "Recipe" ? s.recipes : s.suppliers;
    let item = list.find((x) => x.id === d.target);
    check(item, "Record no longer exists");
    if (d.entity === "Product") {
      check(stock(item) === 0, "Remove or use the remaining stock before deleting this product");
      check(!s.recipes.some((r) => r.lines.some((l) => l.item === item.id) || r.output === item.id || r.replaceItem === item.id), "Remove or update recipes that reference this product first");
    }
    list.splice(list.indexOf(item), 1);
    return;
  }
  if (type === "Settings") {
    text(d.name);
    check(
      ["PHP", "USD", "EUR", "GBP", "INR"].includes(d.currency) &&
        fixed(d.days, 0) <= 365,
    );
    s.settings = { ...d };
    return;
  }
  if (["Product", "Supplier", "Recipe"].includes(type)) {
    let list =
      type === "Product"
        ? s.products
        : type === "Supplier"
          ? s.suppliers
          : s.recipes;
    let old = d.id ? list.find((x) => x.id === d.id) : null;
    check(!d.id || old);
    let x = {
      ...d,
      id: old?.id || id,
      name: text(d.name),
      archived: d.archived === true,
    };
    for (let k of [
      "variant",
      "sku",
      "barcode",
      "size",
      "brand",
      "category",
      "notes",
      "phone",
      "email",
    ])
      if (x[k] != null) check(typeof x[k] === "string" && x[k].length <= 1000);
    const key = (a) =>
      [a.name, a.variant, a.size, a.kind].join("|").toLowerCase();
    check(
      !list.some(
        (a) =>
          a !== old &&
          (key(a) === key(x) ||
            (x.sku && a.sku?.toLowerCase() === x.sku.toLowerCase()) ||
            (x.barcode && a.barcode === x.barcode)),
      ),
      "Duplicate name, variant, barcode or SKU",
    );
    if (type === "Product") {
      check(!x.kind && !x.lines);
      check(!old || old.unit === x.unit, "Base unit cannot change");
      factor(x, x.pack);
      money(x.price);
      money(x.cost);
      fixed(x.min, 3, true);
      x.lots = old?.lots || [];
      if (x.archived)
        check(
          !stock(x) &&
            !s.recipes.some(
              (r) =>
                !r.archived &&
                (r.output === x.id ||
                  r.replaceItem === x.id ||
                  r.lines.some((l) => l.item === x.id)),
            ),
          "Clear stock and archive related recipes first",
        );
    }
    if (type === "Recipe") {
      check(!x.lots);
      check(["Serving", "Add-on", "Prepared"].includes(x.kind));
      fixed(x.yield);
      money(x.price);
      if (x.kind === "Prepared") find(s.products, x.output);
      else x.output = "";
      if (x.kind === "Add-on" && x.replaceItem) find(s.products, x.replaceItem);
      else x.replaceItem = "";
      for (let l of group(x.lines)) {
        let p = find(s.products, l.item);
        convert(p, l.unit, l.qty);
        check(
          x.kind !== "Prepared" || x.output !== p.id,
          "Output cannot be its own ingredient",
        );
      }
      recipeCost(s, x);
    }
    if (old) list[list.indexOf(old)] = x;
    else list.push(x);
    return;
  }
  let h = {
    id,
    type,
    date,
    at,
    data: d,
    moves: [],
    details: [],
    total: 0,
    cogs: 0,
    discount: 0,
  };
  function receive(p, q, cost, expiry = "") {
    if (expiry)
      check(
        typeof expiry === "string" && day(expiry) >= date,
        "Expiry precedes receipt",
      );
    let lot = { date, expiry, q, cost, ref: id };
    p.lots.push(lot);
    int(stock(p));
    int(value(p));
    h.moves.push({
      item: p.id,
      name: p.name,
      q,
      cost,
      unit: p.unit,
      expiry,
      ref: id,
    });
  }
  function take(p, q, allowExpired = false) {
    let need = q,
      total = 0;
    for (let l of [...p.lots].sort(
      (a, b) =>
        (a.expiry || "z").localeCompare(b.expiry || "z") ||
        a.date.localeCompare(b.date),
    )) {
      if (!need) break;
      if (
        !l.q ||
        l.date > date ||
        (!allowExpired && l.expiry && l.expiry < posted)
      )
        continue;
      let n = Math.min(need, l.q),
        cost = mul(l.cost, n, l.q);
      l.q -= n;
      l.cost -= cost;
      need -= n;
      total = int(total + cost);
      h.moves.push({
        item: p.id,
        name: p.name,
        q: -n,
        cost,
        unit: p.unit,
        expiry: l.expiry,
        ref: l.ref,
      });
    }
    check(!need, "Insufficient eligible stock: " + p.name);
    return total;
  }
  if (type === "Purchase") {
    if (d.supplier) h.supplier = find(s.suppliers, d.supplier).name;
    for (let l of group(d.lines)) {
      let p = find(s.products, l.item),
        q = convert(p, l.unit, l.qty),
        c = mul(fixed(l.qty), money(l.cost));
      receive(p, q, c, l.expiry);
      h.total = int(h.total + c);
      p.cost = String(mul(money(l.cost), 1000, factor(p, l.unit)) / 100);
      h.details.push({ ...l, name: p.name, total: c });
    }
  } else if (type === "Sale" || type === "Preparation") {
    if (type === "Preparation") check(d.lines.length === 1);
    function make(r, n, skip) {
      let cost = 0;
      if (skip)
        check(
          r.lines.some((l) => l.item === skip),
          "This substitution does not match the selected recipe",
        );
      for (let l of r.lines) {
        if (l.item === skip) continue;
        let p = find(s.products, l.item);
        cost = int(cost + take(p, requirement(p, l, n, fixed(r.yield))));
      }
      return cost;
    }
    for (let l of group(d.lines)) {
      let n = fixed(l.qty),
        p = s.products.find((a) => a.id === l.item);
      let cost, price, name, recipe, addon, extended;
      if (p) {
        check(!p.archived && type === "Sale" && !l.addon);
        let u = l.unit || p.unit;
        let baseQty = convert(p, u, l.qty);
        cost = take(p, baseQty);
        extended = mul(baseQty, money(p.price));
        price = mul(money(p.price), factor(p, u));
        name = p.name + " " + (p.variant || "");
      } else {
        recipe = find(s.recipes, l.item);
        check(
          recipe.kind === (type === "Sale" ? "Serving" : "Prepared"),
          "Wrong recipe type",
        );
        name = recipe.name + " " + (recipe.size || "");
        price = money(recipe.price);
        if (l.addon) addon = find(s.recipes, l.addon);
        cost = make(recipe, n, addon?.replaceItem);
        if (type === "Preparation") {
          let output = find(s.products, recipe.output);
          receive(output, n, cost, l.expiry);
          output.cost = String(mul(cost, 1000, n) / 100);
          price = 0;
        }
        if (addon) {
          check(addon.kind === "Add-on" && type === "Sale");
          cost += make(addon, n);
          price = int(price + money(addon.price));
          name += " + " + addon.name;
        }
      }
      let total = extended ?? mul(n, price);
      h.total = int(h.total + total);
      h.cogs = int(h.cogs + cost);
      h.details.push({ ...l, name, price, total, cost, recipe, addon });
    }
    if (type === "Sale") {
      h.discount = money(d.discount || 0);
      check(h.discount <= h.total, "Discount exceeds subtotal");
      h.total -= h.discount;
    }
  } else if (type === "Adjustment") {
    check(reasons.includes(d.reason));
    let p = find(s.products, d.item),
      n = fixed(d.qty, 3, d.reason === "Stocktake");
    if (d.reason === "Stocktake") n -= stock(p);
    else if (
      ["Damage", "Waste", "Supplier return", "Correction −"].includes(d.reason)
    )
      n = -n;
    check(n, "No change");
    if (n > 0) receive(p, n, mul(n, money(p.cost)), d.expiry);
    else h.cogs = take(p, -n, true);
    h.reason = d.reason;
  } else if (type === "Expense") {
    h.total = fixed(d.amount, 2);
    h.reason = text(d.name);
  } else throw Error("Unknown operation");
  s.history.push(h);
}
export function replay(events) {
  let s = empty();
  for (let e of events) apply(s, e);
  return s;
}
export function report(s, from = "", to = "9999") {
  let r = {
    Revenue: 0,
    COGS: 0,
    "Gross profit": 0,
    Expenses: 0,
    Purchases: 0,
    Waste: 0,
  };
  for (let h of s.history) {
    if (h.date < from || h.date > to) continue;
    if (h.type === "Sale") {
      r.Revenue += h.total;
      r.COGS += h.cogs;
    }
    if (h.type === "Purchase") r.Purchases += h.total;
    if (h.type === "Expense") r.Expenses += h.total;
    if (["Damage", "Waste"].includes(h.reason)) r.Waste += h.cogs;
  }
  r["Gross profit"] = r.Revenue - r.COGS;
  return r;
}
