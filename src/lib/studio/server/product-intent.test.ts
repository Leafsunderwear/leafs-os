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
test("mentioning the logo without placing it is not the overlay", () => {
  expect(logoIntent("Zorg dat de anti-chafe panels kloppen, het logo is goed zo").wanted).toBe(false);
  expect(logoIntent("Voeg de anti-chafe panels tussen de benen toe zoals bij het logo").wanted).toBe(false);
  expect(logoIntent("Zet het logo onderaan in het midden").wanted).toBe(true);
});
test("'no logos' is not a request, 'logo mag weg' switches it off", () => {
  expect(logoIntent("Simple and functional, no logos.").wanted).toBe(false);
  expect(logoIntent("Grey training shoes. Simple and functional, no logos.").wanted).toBe(false);
  expect(logoIntent("Het logo linksboven mag weg").removeOverlay).toBe(true);
  expect(logoIntent("Het logo linksboven mag weg").wanted).toBe(false);
});
