import { describe, expect, it } from "vitest";
import { splitBottomNav } from "./bottom-nav-split";

describe("splitBottomNav", () => {
  it("portal (5 sectiuni): toate sunt taburi, fara „Mai mult”", () => {
    const items = ["Contul meu", "Note", "Prezenta", "Taxe", "Materiale"];
    expect(splitBottomNav(items)).toEqual({ tabs: items, overflow: [] });
  });

  it("admin (7 sectiuni): primele 4 taburi, restul in „Mai mult”", () => {
    const items = ["Panou", "Studenti", "Taxe", "Materiale", "Galerie", "Absolventi", "Istoric"];
    expect(splitBottomNav(items)).toEqual({
      tabs: ["Panou", "Studenti", "Taxe", "Materiale"],
      overflow: ["Galerie", "Absolventi", "Istoric"],
    });
  });

  it("o sectiune peste limita merge in „Mai mult” impreuna cu ultima care ar fi incaput", () => {
    expect(splitBottomNav([1, 2, 3, 4, 5, 6])).toEqual({ tabs: [1, 2, 3, 4], overflow: [5, 6] });
  });
});
