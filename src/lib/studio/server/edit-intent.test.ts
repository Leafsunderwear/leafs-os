import { test, expect } from "vitest";
import { wantsEditOfReference } from "./edit-intent";
test("keep-the-same requests are edits", () => {
  expect(wantsEditOfReference("Laat alles van de image hetzelfde pas alleen de achtergrond aan naar wit.")).toBe(true);
  expect(wantsEditOfReference("Haal het logo linksboven weg. \n\nVerander verder niks.")).toBe(true);
  expect(wantsEditOfReference("Only change the background to light grey")).toBe(true);
  expect(wantsEditOfReference("Keep everything else the same, remove the text")).toBe(true);
});
test("new image descriptions are not", () => {
  expect(wantsEditOfReference("The black boxer folded on a white linen bed, soft daylight, minimal")).toBe(false);
  expect(wantsEditOfReference("Man in black LEAFS boxer in a bright bathroom, morning light")).toBe(false);
});
