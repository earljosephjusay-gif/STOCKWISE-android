import { event } from "./storage.mjs";
import { today } from "./ledger.mjs";
export function sample(bev) {
  let events = [];
  function add(type, data, days = 0) {
    let e = event(type, data, today(days));
    e.at = Date.now() + days * 86400000 - (100 - events.length) * 60000;
    events.push(e);
    return e.id;
  }
  add("Settings", {
    name: bev ? "Bean & Co." : "Fresh Mart",
    currency: "PHP",
    days: "7",
  });
  let a = add("Supplier", {
      name: bev ? "Bean Supply Co." : "Greenfield Farms",
    }),
    b = add("Supplier", { name: "Metro Wholesale" });
  const data = bev
    ? [
        "Fresh Milk",
        "Coffee Beans",
        "Vanilla Syrup",
        "Paper Cups",
        "Matcha Powder",
        "Sugar",
        "Ice",
        "Water",
        "Oat Milk",
        "Tea Leaves",
        "Caramel Syrup",
        "Lids",
        "Honey",
        "Cocoa Powder",
        "Cream",
        "Cinnamon",
        "Lemons",
        "Strawberries",
        "Mint",
        "Chocolate Chips",
      ]
    : [
        "Whole Milk",
        "White Bread",
        "Fresh Eggs",
        "Jasmine Rice",
        "Orange Juice",
        "Cooking Oil",
        "Brown Sugar",
        "Corn Flakes",
        "Instant Coffee",
        "Spaghetti",
        "Canned Tuna",
        "Apples",
        "Butter",
        "Cheddar Cheese",
        "Tomatoes",
        "Bananas",
        "Carrots",
        "Pork Sausage",
        "Potato Chips",
        "Mineral Water",
        "Yogurt",
        "Laundry Soap",
        "Flour",
        "Soy Sauce",
        "Chicken Breast",
        "Toothpaste",
        "Ground Beef",
        "Pancake Mix",
        "Mangoes",
        "Green Tea",
        "Oatmeal",
        "Salt",
      ];
  let ids = data.map((name, i) =>
    add("Product", {
      name,
      sku: (bev ? "IN" : "PR") + "-" + (1001 + i),
      category: bev
        ? ["Dairy", "Coffee", "Syrup", "Packaging", "Tea"][i] || "Pantry"
        : ["Dairy", "Bakery", "Dairy", "Grains", "Drinks"][i] || "Groceries",
      unit: bev
        ? ["ml", "g", "ml", "pcs", "g"][i] || "pcs"
        : i === 3
          ? "kg"
          : "pcs",
      pack: "box",
      ratio: "12",
      cost: String(35 + i),
      price: String(65 + i),
      min: String(
        bev
          ? [1000, 500, 250, 20, 200][i] || 10
          : [10, 12, 15, 20, 10][i] || 10,
      ),
    }),
  );
  let line = (i, qty) => ({
    item: ids[i],
    qty: String(qty),
    unit: bev
      ? ["ml", "g", "ml", "pcs", "g"][i] || "pcs"
      : i === 3
        ? "kg"
        : "pcs",
  });
  add(
    "Purchase",
    {
      supplier: b,
      lines: ids.map((id, i) => ({
        ...line(
          i,
          bev
            ? [840, 390, 120, 8, 80][i] || 30 + i
            : [4, 5, 6, 8, 3][i] || 25 + i,
        ),
        cost: String(bev && i < 5 ? [0.09, 0.85, 0.38, 4, 2][i] : 32 + i * 2),
        expiry: i < 3 ? today(3 + i) : "",
      })),
    },
    -5,
  );
  let latte;
  if (bev)
    latte = add("Recipe", {
      name: "Café Latte",
      kind: "Serving",
      size: "Regular",
      price: "145",
      yield: "1",
      lines: [line(0, 180), line(1, 18), line(3, 1)],
    });
  add("Sale", { lines: [line(9, 2)] }, -1);
  add("Adjustment", { reason: "Waste", item: ids[6], qty: "2" }, -1);
  add("Sale", { lines: [line(8, 3), line(10, 2)] });
  add("Expense", { name: "Delivery fee", amount: "350" });
  add("Purchase", {
    supplier: a,
    lines: [
      { ...line(11, 30), cost: "85" },
      { ...line(12, 15), cost: "90" },
    ],
  });
  add("Sale", {
    lines: bev
      ? [{ item: latte, qty: "2" }]
      : [line(7, 3), line(13, 2), line(15, 5)],
  });
  return events;
}
