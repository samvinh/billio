import { formatMoney } from "./money";
import {
  listItems,
  selectedSharers,
  splitEvenly,
  sumDollars,
  toggleSharer,
} from "./splitView";

const people = [
  { id: "a", name: "Alex" },
  { id: "b", name: "Bo" },
  { id: "c", name: "Cy" },
];

test("puts the minus sign before the dollar sign, and never on zero", () => {
  expect(formatMoney(-5)).toBe("-$5.00");
  expect(formatMoney(-0)).toBe("$0.00");
  expect(formatMoney(-0.001)).toBe("$0.00");
  expect(formatMoney(2.6)).toBe("$2.60");
});

test("treats nobody, everybody and unknown IDs as everyone", () => {
  expect(selectedSharers(undefined, people)).toEqual([]);
  expect(selectedSharers(["c", "b", "a"], people)).toEqual([]);
  expect(selectedSharers(["gone"], people)).toEqual([]);
  expect(selectedSharers(["gone", "c", "a"], people)).toEqual(["a", "c"]);
});

test("toggles people, going back to everyone", () => {
  expect(toggleSharer([], people, "b")).toEqual(["b"]);
  expect(toggleSharer(["b"], people, "a")).toEqual(["a", "b"]);
  expect(toggleSharer(["a", "b"], people, "a")).toEqual(["b"]);
  expect(toggleSharer(["b"], people, "b")).toEqual([]);
  expect(toggleSharer(["a", "b"], people, "c")).toEqual([]);
  expect(toggleSharer(["gone", "a"], people, "a")).toEqual([]);
});

test("skips blank and uncountable rows", () => {
  const rows = [
    { id: "1", qty: 1, price: 0 },
    { id: "2", qty: "", name: "Soup", price: 5 },
    { id: "3", qty: 2, price: 1.5 },
    { id: "4", qty: 1, name: "Water", price: 0 },
    { id: "5", qty: 1, name: "  ", price: 0 },
  ];
  expect(listItems(rows, people).map((i) => [i.name, i.cents])).toEqual([
    ["Unnamed item", 300],
    ["Water", 0],
  ]);
});

test("gives extra cents to the first people", () => {
  const totals = (total) => splitEvenly(total, people).map((s) => s.total);
  expect(totals(10)).toEqual([3.34, 3.33, 3.33]);
  expect(totals(0.02)).toEqual([0.01, 0.01, 0]);
  expect(sumDollars(totals(58.6))).toBe(58.6);
});
