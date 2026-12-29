import { test, expect } from "vitest";
import { productsFromInstructions } from "./product-intent";
import { logoIntent } from "./logo-intent";
const real = "Pas de boxer aan naar de boxer van LEAFS, dus met de juiste logo op de waistband, ant chafe panels etc.\n\nLaat voor de rest alles hetzelfde dus vervang alleen de boxer.";
test("LEAFS boxer request adds black product refs", () => {
  expect(productsFromInstructions(real)).toEqual(["boxer_black"]);
  expect(productsFromInstructions("Vervang de onderbroek door de groene LEAFS boxer")).toEqual(["boxer_green"]);
  expect(productsFromInstructions("Make the background white")).toEqual([]);
});
test("logo on the waistband is not the logo overlay", () => {
  expect(logoIntent(real).wanted).toBe(false);
  expect(logoIntent("Zet het logo rechtsboven").wanted).toBe(true);
});
