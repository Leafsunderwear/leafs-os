import { test, expect } from "vitest";
import { logoIntent } from "./logo-intent";
test("logo only", () => {
  const r = logoIntent("Zet het LEAFS logo onderaan in het midden");
  expect(r).toMatchObject({ wanted: true, logoOnly: true, position: "bottom_center" });
});
test("logo plus other change", () => {
  const r = logoIntent("Maak de achtergrond lichtgrijs. Zet het logo rechtsboven.");
  expect(r).toMatchObject({ wanted: true, logoOnly: false, position: "top_right", rest: "Maak de achtergrond lichtgrijs." });
});
test("remove fake logo and place real one", () => {
  const r = logoIntent("Verwijder het nagemaakte logo onderaan en zet het echte LEAFS logo onderaan");
  expect(r.wanted).toBe(true);
  expect(r.logoOnly).toBe(false);
  expect(r.rest).toMatch(/Verwijder/);
  expect(r.position).toBe("bottom_center");
});
test("no logo", () => {
  expect(logoIntent("Maak het lichter").wanted).toBe(false);
});
