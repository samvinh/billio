import { COMMON_DISHES } from "../config/commonDishes";
import {
  parseSavedNames,
  rememberNames,
  suggestNames,
} from "./nameSuggestions";

const past = (name, count = 1, lastUsed = 0) => ({
  name,
  count,
  lastUsed,
  rowIds: [],
});
const row = (id, name) => ({ id, name, qty: 1, price: 0 });
const summary = (list) => list.map(({ name, count }) => [name, count]);

describe("the common dishes", () => {
  const folded = COMMON_DISHES.map((name) =>
    name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  );

  it("has about 250 or more, with no duplicates", () => {
    expect(COMMON_DISHES.length).toBeGreaterThanOrEqual(250);
    expect(new Set(folded).size).toBe(folded.length);
  });

  it("has tidy names that start with a capital and fit", () => {
    COMMON_DISHES.forEach((name) => {
      expect(name).toBe(name.trim().replace(/\s+/g, " "));
      expect(name[0]).toBe(name[0].toUpperCase());
      expect(name.length).toBeGreaterThan(1);
      expect(name.length).toBeLessThanOrEqual(60);
    });
  });
});

describe("suggestNames", () => {
  it("gives nothing for blank text or a limit of 0", () => {
    ["", "   ", null, undefined].forEach((text) =>
      expect(suggestNames(text, [past("Burger")])).toEqual([])
    );
    expect(suggestNames("bu", [], 0)).toEqual([]);
  });

  it("orders past starts, dish starts, past words, then dish words", () => {
    const names = [past("Truffle burger", 9), past("Bulgogi bowl")];
    const found = suggestNames("bu", names, 50);
    expect(found[0]).toBe("Bulgogi bowl");
    expect(found[1]).toBe("Burger");
    const word = found.indexOf("Truffle burger");
    expect(found.indexOf("Butter chicken")).toBeLessThan(word);
    expect(found.indexOf("Veggie burger")).toBeGreaterThan(word);
  });

  it("returns 3 by default and as many as asked", () => {
    expect(suggestNames("ch", [])).toHaveLength(3);
    expect(suggestNames("ch", [], 7)).toHaveLength(7);
  });

  it("ranks past names by how often, then how recently", () => {
    const names = [past("Zed a", 1, 5), past("Zed b", 3, 1), past("Zed c", 1, 9)];
    expect(suggestNames("zed", names)).toEqual(["Zed b", "Zed c", "Zed a"]);
    expect(names[0].name).toBe("Zed a"); // not reordered in place
  });

  it("ignores case and accents both ways", () => {
    expect(suggestNames("CREME", [])).toEqual(["Crème brûlée"]);
    expect(suggestNames("jalapeno", [])).toEqual(["Jalapeño poppers"]);
    expect(suggestNames("púré", [past("Puree")])).toEqual(["Puree"]);
    expect(suggestNames("cafe", [])).toEqual([
      "Café au lait",
    ]);
    // the same letters, composed and decomposed
    expect(suggestNames("cafe\u0301 au", [])).toEqual(["Café au lait"]);
  });

  it("treats the iPhone's curly apostrophe as a plain one", () => {
    expect(suggestNames("general tso\u2019", [])).toEqual([
      "General Tso's chicken",
    ]);
  });

  it("matches the start of later words, not the middle of one", () => {
    expect(suggestNames("cheese", [], 50)).toContain("Mac and cheese");
    expect(suggestNames("urger", [])).toEqual([]);
    expect(suggestNames("wing", [past("Half-wings")])[0]).toBe("Half-wings");
  });

  it("treats a space at the end as a finished word", () => {
    const found = suggestNames("ice ", [], 50);
    expect(found).toContain("Ice cream");
    expect(found).not.toContain("Iced tea");
    expect(suggestNames("  ice   cr", [])).toEqual(["Ice cream"]);
  });

  it("has no duplicates, and keeps the person's spelling", () => {
    const found = suggestNames("burg", [past("BURGER")], 50);
    expect(found[0]).toBe("BURGER");
    expect(found).not.toContain("Burger");
    expect(suggestNames("cafe au", [past("Cafe au lait")])).toEqual([
      "Cafe au lait",
    ]);
  });

  it("never suggests what is typed, whatever its case or accents", () => {
    expect(suggestNames("Burger", [past("Burger")], 50)).not.toContain(
      "Burger"
    );
    expect(suggestNames("Burger ", [], 50)).not.toContain("Burger");
    expect(suggestNames("burger", [], 50)).not.toContain("Burger");
    expect(suggestNames("BURGER ", [past("burger")], 50)).not.toContain(
      "burger"
    );
    expect(suggestNames("Creme brulee", [])).toEqual([]);
    expect(suggestNames("general tso\u2019s chicken", [])).toEqual([]);
  });

  it("takes regular expression characters as plain text", () => {
    [".", "*", "+", "?", "(", ")", "[", "]", "{", "\\", "^", "$", "|", ".*"]
      .forEach((text) =>
        expect(() => suggestNames(text, [past("Burger")])).not.toThrow()
      );
    expect(suggestNames(".*", [past("Burger")])).toEqual([]);
    expect(suggestNames("c++", [past("C++ cake")])).toEqual(["C++ cake"]);
    expect(suggestNames("(lar", [past("Fries (large)")])).toEqual([
      "Fries (large)",
    ]);
  });

  it("works with emoji", () => {
    const names = [past("🍕 slice"), past("Party 🎉 platter")];
    expect(suggestNames("🍕", names)).toEqual(["🍕 slice"]);
    expect(suggestNames("🎉", names)).toEqual(["Party 🎉 platter"]);
  });

  it("takes under 5 ms a call with 200 past names", () => {
    const names = Array.from({ length: 200 }, (_, i) =>
      past(`Crème dish number ${i}`, i % 7, i)
    );
    const texts = ["c", "ch", "number 1", "zzz", "brulee"];
    texts.forEach((text) => suggestNames(text, names)); // warm up
    const start = performance.now();
    for (let i = 0; i < 100; i++) suggestNames(texts[i % 5], names);
    expect((performance.now() - start) / 100).toBeLessThan(5);
  });
});

describe("rememberNames", () => {
  it("adds names, counting each row once however often it is saved", () => {
    const rows = [row("1", "Pad thai"), row("2", " pad  THAI "), row("3", "Pho")];
    const once = rememberNames([], rows, 100);
    expect(summary(once)).toEqual([
      ["pad THAI", 2],
      ["Pho", 1],
    ]);
    expect(rememberNames(once, rows, 999)).toEqual(once);
  });

  it("counts the same name again on a new row", () => {
    const first = rememberNames([], [row("1", "Pho")], 1);
    const next = rememberNames(first, [row("2", "pho")], 2);
    expect(next).toEqual([
      { name: "pho", count: 2, lastUsed: 2, rowIds: ["1", "2"] },
    ]);
    // the old row coming back is still not counted twice
    expect(rememberNames(next, [row("1", "Pho")], 3)[0].count).toBe(2);
  });

  it("moves the count when a row is renamed", () => {
    const half = rememberNames([], [row("1", "Marg")], 1);
    const full = rememberNames(half, [row("1", "Margarita")], 2);
    expect(summary(full)).toEqual([["Margarita", 1]]);
    expect(rememberNames(full, [row("1", "")], 3)).toEqual([]);
  });

  it("keeps the rest of a name's count after a rename", () => {
    const list = rememberNames([past("Pho", 4)], [row("1", "Pho")], 1);
    const renamed = rememberNames(list, [row("1", "Ramen")], 2);
    expect(summary(renamed)).toEqual([
      ["Pho", 4],
      ["Ramen", 1],
    ]);
  });

  it("takes a spelling fix without counting it again", () => {
    const list = rememberNames([], [row("1", "creme brulee")], 1);
    const fixed = rememberNames(list, [row("1", "Crème brûlée")], 2);
    expect(summary(fixed)).toEqual([["Crème brûlée", 1]]);
  });

  it("forgets nothing when rows are deleted", () => {
    const list = rememberNames([], [row("1", "Pho")], 1);
    expect(rememberNames(list, [], 2)).toEqual(list);
  });

  it("ignores blank, overlong and broken rows", () => {
    const rows = [
      row("1", "   "),
      row("2", "x".repeat(61)),
      row("3", undefined),
      row("4", 12),
      { name: "No id" },
      null,
      row("5", "x".repeat(60)),
      row("6", "🍕".repeat(60)),
    ];
    expect(rememberNames([], rows, 1).map((p) => p.rowIds[0])).toEqual([
      "5",
      "6",
    ]);
  });

  it("changes nothing it was given", () => {
    const list = [past("Pho", 2)];
    const rows = [row("1", "Pho")];
    const copy = JSON.stringify([list, rows]);
    expect(rememberNames(list, rows, 1)).not.toBe(list);
    expect(JSON.stringify([list, rows])).toBe(copy);
  });

  it("keeps 200, dropping the least used, then the oldest", () => {
    const list = Array.from({ length: 200 }, (_, i) =>
      past(`Dish ${i}`, i === 0 ? 1 : 2, i)
    );
    list[1] = past("Dish 1", 1, 50);
    const next = rememberNames(list, [row("n", "New")], 1000);
    const names = next.map((p) => p.name);
    expect(names).toHaveLength(200);
    expect(names).not.toContain("Dish 0");
    expect(names).toContain("Dish 1");
    expect(names).toContain("New");
  });

  it("limits old row ids but never those on the bill", () => {
    let list = [];
    for (let i = 0; i < 50; i++) {
      list = rememberNames(list, [row(`${i}`, "Beer")], i);
    }
    expect(list[0].count).toBe(50);
    expect(list[0].rowIds).toHaveLength(21);

    const many = Array.from({ length: 40 }, (_, i) => row(`m${i}`, "Beer"));
    const big = rememberNames(list, many, 99);
    expect(big[0].count).toBe(90);
    expect(rememberNames(big, many, 100)).toEqual(big);
  });
});

describe("parseSavedNames", () => {
  it("reads back what was saved", () => {
    const list = rememberNames([], [row("1", "Pho")], 5);
    expect(parseSavedNames(JSON.stringify(list))).toEqual(list);
  });

  it("turns anything broken into an empty list", () => {
    [null, undefined, "", "oops", "[", "{}", "5", '"a"', "null", "[null,1]"]
      .forEach((text) => expect(parseSavedNames(text)).toEqual([]));
  });

  it("drops bad entries and repairs the rest", () => {
    const saved = [
      { name: "  Pho  ", count: 2, lastUsed: "x", rowIds: ["a", "a", 3, ""] },
      { name: "PHO", count: 9 },
      { name: "", count: 1 },
      { name: "x".repeat(61), count: 1 },
      { name: "No count" },
      { name: "Bad count", count: -1 },
      { name: "Half", count: 1.5 },
      { name: 7, count: 1 },
      { name: "Tea", count: 1 },
    ];
    expect(parseSavedNames(JSON.stringify(saved))).toEqual([
      { name: "Pho", count: 2, lastUsed: 0, rowIds: ["a"] },
      { name: "Tea", count: 1, lastUsed: 0, rowIds: [] },
    ]);
  });

  it("keeps no more than 200", () => {
    const saved = Array.from({ length: 500 }, (_, i) => past(`Dish ${i}`));
    expect(parseSavedNames(JSON.stringify(saved))).toHaveLength(200);
  });
});
