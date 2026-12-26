import { columnDefs, formatPrice } from "./gridConfig";

test.each([
  [14.5, "14.50"],
  [9, "9.00"],
  ["7.2", "7.20"],
  [0, "0.00"],
  [-2.5, "-2.50"],
  [1.15, "1.15"],
  // Rounding these would hide what is charged
  [1.005, 1.005],
  [2.999, 2.999],
  [undefined, undefined],
  [null, null],
  ["", ""],
  ["abc", "abc"],
])("shows the price %p as %p", (value, shown) => {
  expect(formatPrice({ value })).toBe(shown);
});

test("formats only the price column", () => {
  const formatted = columnDefs.filter((column) => column.valueFormatter);
  expect(formatted.map((column) => column.field)).toEqual(["price"]);
});
