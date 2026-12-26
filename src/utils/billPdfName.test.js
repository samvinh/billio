import { billTitle, pdfFileName } from "./billPdfName";

const now = new Date(2026, 11, 26, 19, 42);
const people = (...names) => names.map((name, i) => ({ id: `${i}`, name }));
const END = " - Dec 26, 2026 - 7.42 PM - $140.80.pdf";
const named = (billName, names = [], total = 140.8, date = now) =>
  pdfFileName({ billName, people: people(...names), total }, date);

test("has the name, date, time and total", () => {
  expect(named("Friday dinner")).toBe(`Friday dinner${END}`);
});

test.each([
  [[], "Bill"],
  [["Alex"], "Bill with Alex"],
  [["Alex", "Bo"], "Bill with Alex and Bo"],
  [["Alex", "Bo", "Cy"], "Bill with Alex, Bo and Cy"],
  [["Alex", "Bo", "Cy", "Di"], "Bill with Alex, Bo and 2 others"],
  [["Alex", "Bo", "Cy", "Di", "Ed"], "Bill with Alex, Bo and 3 others"],
])("uses the people %j without a bill name", (names, title) => {
  expect(named("  ", names)).toBe(`${title}${END}`);
  expect(billTitle("", people(...names))).toBe(title);
});

test("gives two bills on the same day different names", () => {
  const later = new Date(2026, 11, 26, 19, 43);
  const morning = new Date(2026, 11, 26, 7, 42);
  const all = [
    named("Dinner"),
    named("Dinner", [], 140.81),
    named("Dinner", [], 140.8, later),
    named("Dinner", [], 140.8, morning),
    named("Lunch"),
  ];
  expect(new Set(all).size).toBe(all.length);
});

test("writes a negative or huge total", () => {
  expect(named("Refund", [], -5)).toBe(
    "Refund - Dec 26, 2026 - 7.42 PM - -$5.00.pdf"
  );
  expect(named("x", [], 12612857.61)).toContain(" - $12612857.61.pdf");
});

test.each([
  ['a/b\\c:d*e?f"g<h>i|j', "a-b-c-d-e-f-g-h-i-j"],
  [".hidden", "hidden"],
  ["Tab\tand\nline", "Tab-and-line"],
  ["CON", "Bill CON"],
  ["lpt1.old", "Bill lpt1.old"],
  ["Contra", "Contra"],
  ["Tacos \u{1f32e}", "Tacos \u{1f32e}"],
  ["half \ud83c emoji", "half emoji"],
])("makes %j safe", (billName, title) => {
  expect(named(billName)).toBe(`${title}${END}`);
});

test.each(["///", ' :*?" ', "...", "\u202e"])(
  "falls back to the people when the name is only %j",
  (billName) => {
    expect(named(billName, ["Alex", "??"])).toBe(`Bill with Alex${END}`);
    expect(named(billName)).toBe(`Bill${END}`);
  }
);

test.each([
  ["a".repeat(500), []],
  ["\u{1f355}".repeat(200), []],
  ["\u6f22".repeat(200), []],
  ["", ["W".repeat(30), "M".repeat(30), "N".repeat(30)]],
  ["", ["\u{1f355}".repeat(30), "\u6f22".repeat(30), "Bo", "Cy"]],
])("shortens only the names to fit (%#)", (billName, names) => {
  const file = named(billName, names, -12612857.61);
  expect(file.length).toBeLessThanOrEqual(120);
  expect(encodeURIComponent(file).replace(/%../g, "x").length).toBeLessThan(
    256
  );
  expect(file).toMatch(/ - Dec 26, 2026 - 7\.42 PM - -\$12612857\.61\.pdf$/);
  if (names.length > 3) expect(file).toContain(" and 2 others - ");
});
