import { emptyBill } from "./calculatorUtils";
import { splitMessage } from "./splitMessage";

const bill = (changes) => ({
  ...emptyBill,
  billName: "Picnic",
  rowData: [{ id: "r", name: "Secret dish", qty: 1, price: 100 }],
  ...changes,
});
const people = [
  { id: "a", name: "Ana" },
  { id: "b", name: "Ben" },
];

test("lists what each person pays and what's included", () => {
  expect(splitMessage(bill({ people, taxPercentage: 8, tip: 20 }))).toBe(
    "Picnic: $128.00\nAna $64.00\nBen $64.00\nIncludes tax and tip"
  );
});

test("follows who had what, and names fees and estimated tax", () => {
  const rowData = [
    { id: "1", qty: 1, price: 30, sharedBy: ["a"] },
    { id: "2", qty: 1, price: 10, sharedBy: ["b"] },
  ];
  const text = splitMessage(
    bill({
      people,
      rowData,
      splitMode: "item",
      taxPercentage: 10,
      taxPercentEstimated: true,
      tip: 4,
      fees: 2,
    })
  );
  expect(text).toBe(
    "Picnic: $50.00\nAna $37.50\nBen $12.50\n" +
      "Includes estimated tax, tip and fees"
  );
});

test("splits a count of ways with no people", () => {
  expect(splitMessage(bill({ splitDivisor: 4 }))).toBe(
    "Picnic: $100.00\nSplit 4 ways: $25.00 each"
  );
  expect(splitMessage(bill({ splitDivisor: 3, billName: "" }))).toBe(
    "Bill: $100.00\nSplit 3 ways: 1 pays $33.34, 2 pay $33.33"
  );
});

test.each([
  ["nobody to split with", {}],
  ["one person", { people: [people[0]] }],
  ["nothing entered", { people, rowData: [] }],
  ["an unusable count", { splitDivisor: 2.5 }],
])("is empty with %s", (_, changes) => {
  expect(splitMessage(bill(changes))).toBe("");
});
