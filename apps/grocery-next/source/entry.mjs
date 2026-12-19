import { start } from "./workspace.mjs";
import { screen, interact } from "./shell.mjs";
export const config = {
  app: "ph.edu.stockwise.grocery.next",
  slug: "grocery-next",
  name: "Grocery Next",
  sector: "grocery",
  edition: "next",
  accent: "#007577",
  noun: "Products",
};
start(config, screen, interact);
