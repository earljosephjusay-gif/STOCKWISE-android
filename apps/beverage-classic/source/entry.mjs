import { start } from "./workspace.mjs";
import { screen, interact } from "./shell.mjs";
export const config = {
  app: "ph.edu.stockwise.beverage",
  slug: "beverage-classic",
  name: "Beverage Classic",
  sector: "beverage",
  edition: "classic",
  accent: "#b45828",
  noun: "Ingredients",
};
start(config, screen, interact);
