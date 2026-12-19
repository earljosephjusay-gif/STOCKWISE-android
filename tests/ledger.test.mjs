import test from "node:test";
import assert from "node:assert/strict";
import {
  stock,
  value,
  replay,
  report,
  today,
  convert,
  fixed,
  money,
  mul,
  recipeCost,
} from "../shared/web/ledger.mjs";
import { event, backup, decode } from "../shared/web/storage.mjs";
import { sample } from "../shared/web/sample.mjs";
const product = (name, unit = "g") =>
    event("Product", {
      name,
      unit,
      pack: "box",
      ratio: "500",
      min: "1",
      price: "0.50",
      cost: "0.10",
    }),
  p = product("Sugar"),
  b = product("Premix"),
  line = (item, qty, unit = "g", cost = "0.10") => ({
    item: item.id,
    qty,
    unit,
    cost,
  });
const purchase = event(
  "Purchase",
  {
    lines: [
      { ...line(p, 1, "kg", "100"), expiry: today(8) },
      { ...line(p, 1, "box", "100"), expiry: today(1) },
      { ...line(p, 50), expiry: today(-1) },
    ],
  },
  today(-3),
);
const base = [p, b, purchase],
  sell = (q, discount = 0) => event("Sale", { lines: [line(p, q)], discount });
test("metric, bulk and precision", () => {
  assert.equal(convert(p.data, "kg", ".5".replace(".", "0.")), 500000);
  assert.equal(convert(p.data, "box", "0.5"), 250000);
  assert.throws(() => convert(p.data, "L", 1));
  assert.throws(() => fixed(-1));
  assert.throws(() => fixed(0));
  assert.throws(() => money("0.001"));
  assert.equal(mul(money("0.10"), fixed(3)), 30);
});
test("FEFO, expiry exclusion, discount, reporting", () => {
  let state = replay([
    ...base,
    sell(550, 5),
    event("Expense", { name: "rent", amount: 50 }),
  ]);
  assert.equal(stock(state.products[0], today()), 950000);
  assert.equal(value(state.products[0]), 10000);
  assert.deepEqual(report(state), {
    Revenue: 27000,
    COGS: 10500,
    "Gross profit": 16500,
    Expenses: 5000,
    Purchases: 20500,
    Waste: 0,
  });
  assert.throws(() => replay([...base, sell(1501)]));
});
test("invalid discount, duplicate receipt, item, date, missing ingredient, empty sale", () => {
  for (let e of [
    sell(1, 1),
    purchase,
    product("Sugar"),
    { ...sell(3), date: "2025-02-30" },
    event("Sale", { lines: [line({ id: "unknown" }, 2)] }),
    event("Sale", { lines: [] }),
  ])
    assert.throws(() => replay([...base, e]));
});
test("supplier, variant edits, archiving, return, waste and stocktake", () => {
  let v = product("Sugar"),
    sup = event("Supplier", { name: "Farm" });
  v.data.variant = "Fine";
  let edit = event("Product", {
    ...v.data,
    id: v.id,
    name: "Fine sugar",
    archived: true,
  });
  let adj = (reason, qty) => event("Adjustment", { item: p.id, reason, qty });
  let s = replay([
    ...base,
    sup,
    v,
    edit,
    adj("Waste", 50),
    adj("Customer return", 10),
    adj("Stocktake", 1200),
  ]);
  assert.equal(stock(s.products[0]), 1200000);
  assert.equal(report(s).Waste, 500);
  assert.equal(s.suppliers[0].name, "Farm");
  assert.equal(s.products[2].archived, true);
  assert.throws(() =>
    replay([...base, v, edit, event("Purchase", { lines: [line(v, 2)] })]),
  );
});
test("prepared output and add-ons, two sizes, no double deduction, frozen prices", () => {
  let recipe = (kind, size, lines, y = "1") =>
    event("Recipe", {
      kind,
      size,
      name: "Tea",
      lines,
      yield: y,
      price: "20",
      output: b.id,
    });
  let prep = recipe("Prepared", "", [line(p, 100)], "200"),
    drink = recipe("Serving", "Small", [line(b, 30)]),
    large = recipe("Serving", "Large", [line(b, 60)]),
    extra = recipe("Add-on", "Sugar", [line(p, 5)]);
  let events = [
    ...base,
    prep,
    drink,
    large,
    extra,
    event("Preparation", {
      lines: [{ item: prep.id, qty: 200, expiry: today(3) }],
    }),
    event("Sale", {
      lines: [
        { item: drink.id, addon: extra.id, qty: 2 },
        { item: large.id, qty: 1 },
      ],
    }),
    event("Recipe", { ...drink.data, id: drink.id, price: 35 }),
  ];
  let s = replay(events);
  assert.equal(stock(s.products[0]), 1440000);
  assert.equal(stock(s.products[1]), 80000);
  assert.equal(s.history.at(-1).total, 10000);
  assert.equal(s.history.at(-1).details[0].recipe.price, "20");
  assert.equal(recipeCost(s, extra.data), 50);
  assert.throws(() =>
    replay([...events, event("Sale", { lines: [line(large, 2)] })]),
  );
  assert.throws(() => replay([...base, recipe("Serving", "", [])]));
});
test("backup roundtrip, corruption and cross-edition rejection", async () => {
  for (let bev of [true, false]) {
    let e = sample(bev),
      raw = await backup("a", e);
    assert.deepEqual(await decode("a", raw), e);
    await assert.rejects(decode("b", raw));
    await assert.rejects(decode("a", raw.replace("Settings", "X")));
  }
});
test("small sale unit uses extended price, not rounded per-gram rate", () => {
  let rice = product("Rice", "kg");
  rice.data.price = "123.45";
  let s = replay([
    rice,
    event("Purchase", { lines: [line(rice, 1, "kg", 80)] }),
    event("Sale", { lines: [line(rice, 500, "g")] }),
  ]);
  assert.equal(report(s).Revenue, 6173);
  assert.equal(report(s).COGS, 4000);
});
test("substitution skips replaced component only", () => {
  let recipe = event("Recipe", {
      kind: "Serving",
      name: "Tea",
      yield: 1,
      price: 50,
      lines: [line(p, 20)],
    }),
    swap = event("Recipe", {
      kind: "Add-on",
      name: "Alternative",
      replaceItem: p.id,
      yield: 1,
      price: 5,
      lines: [line(b, 10)],
    });
  let s = replay([
    ...base,
    event("Purchase", { lines: [line(b, 50)] }),
    recipe,
    swap,
    event("Sale", { lines: [{ item: recipe.id, addon: swap.id, qty: 2 }] }),
  ]);
  assert.equal(stock(s.products[0]), 1550000);
  assert.equal(stock(s.products[1]), 30000);
  assert.equal(report(s).Revenue, 11000);
});
test("empty db and a large catalog retain distinct identities", () => {
  assert.equal(replay([]).products.length, 0);
  assert.equal(
    replay(Array.from({ length: 1000 }, (_, i) => product("Item " + i)))
      .products.length,
    1000,
  );
});


test("safe permanent deletion preserves historical transaction snapshots", () => {
  let item = product("Remove after sale"),
    buy = event("Purchase", { lines: [{ item: item.id, qty: "1", unit: "g", cost: "0.10" }] }),
    sale = event("Sale", { lines: [{ item: item.id, qty: "1", unit: "g" }], discount: "0" }),
    remove = event("Delete", { entity: "Product", target: item.id }),
    s = replay([item, buy, sale, remove]);
  assert.equal(s.products.length, 0);
  assert.equal(s.history.length, 2);
  assert.equal(s.history[1].details[0].name.trim(), "Remove after sale");
  assert.equal(report(s).Revenue, 50);
  assert.throws(() => replay([item, buy, event("Delete", { entity: "Product", target: item.id })]), /remaining stock/);
});

test("permanent product deletion is blocked while recipes reference it", () => {
  let item = product("Recipe ingredient"),
    recipe = event("Recipe", { kind: "Serving", name: "Tea", yield: "1", price: "20", lines: [line(item, "1")] }),
    remove = event("Delete", { entity: "Product", target: item.id });
  assert.throws(() => replay([item, recipe, remove]), /recipes that reference/);
  let s = replay([item, recipe, event("Delete", { entity: "Recipe", target: recipe.id }), remove]);
  assert.equal(s.products.length, 0);
  assert.equal(s.recipes.length, 0);
});

test("supplier can be removed without rewriting historic purchase data", () => {
  let supplier = event("Supplier", { name: "Temporary supplier" }),
    item = product("Supplier-linked product"),
    buy = event("Purchase", { supplier: supplier.id, lines: [{ item: item.id, qty: "1", unit: "g", cost: "0.10" }] }),
    remove = event("Delete", { entity: "Supplier", target: supplier.id }),
    s = replay([supplier, item, buy, remove]);
  assert.equal(s.suppliers.length, 0);
  assert.equal(s.history[0].supplier, "Temporary supplier");
});
