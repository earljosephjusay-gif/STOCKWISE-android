import { start } from "./workspace.mjs";
import { screen, interact } from "./shell.mjs";
export const config = {
  app: "ph.edu.stockwise.beverage.next",
  slug: "beverage-next",
  name: "Beverage Next",
  sector: "beverage",
  edition: "next",
  accent: "#6845ad",
  noun: "Ingredients",
};
start(config, screen, interact);
