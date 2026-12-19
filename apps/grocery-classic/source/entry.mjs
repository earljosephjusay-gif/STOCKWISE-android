import { start } from "./workspace.mjs";
import { screen, interact } from "./shell.mjs";
export const config = {
  app: "ph.edu.stockwise.app",
  slug: "grocery-classic",
  name: "Grocery Classic",
  sector: "grocery",
  edition: "classic",
  accent: "#148357",
  noun: "Products",
};
start(config, screen, interact);
