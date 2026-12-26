import { calculateBill, emptyBill } from "./calculatorUtils";
import {
  duplicateBill,
  importCurrentBill,
  isBlank,
  loadBills,
  removeBill,
  saveBills,
  summary,
  updateBills,
  upsertBill,
} from "./savedBills";
import { summarizeSplit } from "./splitView";

afterEach(() => {
  jest.restoreAllMocks();
  window.localStorage.clear();
});

const bill = (changes) => ({
  ...emptyBill,
  taxState: "",
  billName: "Picnic",
  people: [
    { id: "p-1", name: "Ana" },
    { id: "p-2", name: "Ben" },
  ],
  rowData: [
    { id: "r-1", name: "Pie", qty: 1, price: 9, sharedBy: ["p-2"] },
    { id: "r-2", name: "Tea", qty: 2, price: 3 },
  ],
  splitMode: "item",
  ...changes,
});

// The total and what each person pays
const owed = (b) => {
  const amounts = calculateBill(b.rowData, b);
  const { shares } = summarizeSplit({ ...b, bill: amounts });
  return [amounts.total, ...shares.map((s) => s.total)];
};

// The same numbers each run
let seed = 7;
const pick = (n) => (seed = (seed * 48271) % 2147483647) % n;
const oneOf = (...values) => values[pick(values.length)];

const randomBill = (n) => {
  const people = Array.from({ length: pick(5) }, (_, i) => ({
    id: `p-${n}-${i}`,
    name: `Guest ${i}`,
  }));
  return {
    ...emptyBill,
    billName: oneOf("", "Lunch"),
    taxState: oneOf("", "NV"),
    people,
    rowData: Array.from({ length: 1 + pick(6) }, (_, i) => ({
      id: `r-${n}-${i}`,
      name: `Dish ${i}`,
      qty: oneOf(1, 2, 3, ""),
      price: oneOf(pick(5000) / 100, -2, ""),
      ...(pick(2) && { sharedBy: people.slice(pick(3)).map((p) => p.id) }),
    })),
    discountPercentage: oneOf(0, 10, "", 150),
    taxPercentage: oneOf(0, 8.375, "", 200),
    taxType: oneOf("percentage", "absolute"),
    taxAmount: oneOf(0, 4.2, "", -1),
    taxPercentEstimated: oneOf(true, false),
    tip: oneOf(0, 18, "", 5.5),
    tipType: oneOf("absolute", "percentage"),
    fees: oneOf(0, 2.5, "", -3),
    splitDivisor: oneOf(1, 3, ""),
    splitMode: oneOf("even", "item"),
  };
};

test("random bills come back with the same total and shares", () => {
  for (let n = 0; n < 300; n++) {
    const original = { ...randomBill(n), showItemCosts: true };
    const list = upsertBill([], "a", original, 1);
    if (!list.length) continue;
    expect(saveBills(list)).toBe(true);
    const [entry] = loadBills();
    expect(entry).toEqual(list[0]);
    expect(owed(entry.bill)).toEqual(owed(original));
    expect(Object.keys(entry.bill).sort()).toEqual(
      [...Object.keys(emptyBill), "taxState"].sort()
    );
  }
});

test("good entries survive bad ones, and bad ones are kept", () => {
  const good = upsertBill([], "a", bill(), 5)[0];
  const bad = [null, 4, { id: "b" }, { bill: {} }, { ...good }];
  window.localStorage.setItem("savedBills", JSON.stringify([...bad, good]));
  expect(loadBills()).toHaveLength(1);
  expect(updateBills((list) => removeBill(list, "a")).ok).toBe(true);
  expect(JSON.parse(window.localStorage.getItem("savedBills"))).toHaveLength(5);
});

test("damaged values are made safe", () => {
  const damaged = {
    id: "a",
    updatedAt: "soon",
    bill: {
      people: "Ana",
      rowData: [null, { id: "x", price: 2, qty: 1, sharedBy: 3 }, { id: "x" }],
      taxPercentage: 900,
      fees: -2,
      splitMode: "odd",
    },
  };
  window.localStorage.setItem("savedBills", JSON.stringify([damaged]));
  const [entry] = loadBills();
  expect(entry).toMatchObject({
    updatedAt: 0,
    bill: { people: [], taxPercentage: 0, fees: 0, splitMode: "even" },
  });
  expect(new Set(entry.bill.rowData.map((r) => r.id)).size).toBe(2);
  expect(entry.bill.rowData[0]).not.toHaveProperty("sharedBy");
});

test("an unreadable value is left alone", () => {
  window.localStorage.setItem("savedBills", "{oops");
  expect(loadBills()).toEqual([]);
  expect(updateBills((list) => upsertBill(list, "a", bill(), 1)).ok).toBe(false);
  expect(window.localStorage.getItem("savedBills")).toBe("{oops");
});

test("reports full or blocked storage and keeps what was saved", () => {
  updateBills((list) => upsertBill(list, "a", bill(), 1));
  const before = window.localStorage.getItem("savedBills");
  jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("full");
  });
  const result = updateBills((list) => upsertBill(list, "b", bill(), 2));
  expect(result.ok).toBe(false);
  expect(result.bills.map((e) => e.id)).toEqual(["a"]);
  expect(window.localStorage.getItem("savedBills")).toBe(before);
});

test("upsert keeps dates when nothing changed, newest first", () => {
  const one = upsertBill([], "a", bill(), 1);
  expect(upsertBill(one, "a", bill({ showItemCosts: true }), 9)).toBe(one);
  const two = upsertBill(one, "b", bill(), 2);
  const changed = upsertBill(two, "a", bill({ tip: 3 }), 3);
  expect(changed.map((e) => [e.id, e.createdAt, e.updatedAt])).toEqual([
    ["a", 1, 3],
    ["b", 2, 2],
  ]);
});

test("a blank bill is never saved and can't replace a saved one", () => {
  const blank = {
    ...emptyBill,
    taxState: "NV",
    taxPercentage: 8,
    rowData: [{ id: "r", qty: 1, price: 0 }],
  };
  expect(isBlank(blank)).toBe(true);
  expect(isBlank(bill())).toBe(false);
  const list = upsertBill([], "a", bill(), 1);
  expect(upsertBill(list, "a", blank, 2)).toBe(list);
});

test("a copy has new IDs that still match, and the same shares", () => {
  const list = upsertBill([], "a", bill(), 1);
  const [copy, original] = duplicateBill(list, "a", 2, "b");
  expect(copy.bill.billName).toBe("Picnic copy");
  expect(copy.bill.rowData[0].sharedBy).toEqual([copy.bill.people[1].id]);
  const ids = ({ bill: b }) => [...b.people, ...b.rowData].map((x) => x.id);
  expect(ids(copy).filter((id) => ids(original).includes(id))).toEqual([]);
  expect(owed(copy.bill)).toEqual(owed(original.bill));
});

test("summarizes a bill for the list", () => {
  const [entry] = upsertBill([], "a", bill({ billName: "" }), 1000);
  expect(summary(entry)).toEqual({
    id: "a",
    title: "Bill with Ana and Ben",
    date: new Date(1000),
    total: 15,
    people: 2,
  });
});

test("brings in the current bill once, with everything it had", () => {
  const stored = {
    billName: "Old one",
    rowData: JSON.stringify([{ name: "Soup", qty: 1, price: 6 }]),
    contributors: "Ana, Ben",
    splitDivisor: "3",
    taxPercentage: "10",
    taxState: "NV",
    taxPercentEstimated: "true",
    tip: "2",
    fees: "1",
  };
  Object.entries(stored).forEach(([k, v]) => window.localStorage.setItem(k, v));
  const { ok, id, bills } = importCurrentBill(1);
  expect(ok).toBe(true);
  expect(bills[0]).toMatchObject({
    id,
    bill: {
      billName: "Old one",
      taxState: "NV",
      taxPercentEstimated: true,
      fees: 1,
    },
  });
  expect(bills[0].bill.people.map((p) => p.name)).toEqual([
    "Ana",
    "Ben",
    "Person 3",
  ]);
  expect(calculateBill(bills[0].bill.rowData, bills[0].bill).total).toBe(9.6);
  expect(importCurrentBill(2)).toMatchObject({ id: null, bills });
});

test("an empty app imports nothing, then stays done", () => {
  expect(importCurrentBill(1)).toEqual({ ok: true, id: null, bills: [] });
  window.localStorage.setItem("billName", "Later");
  expect(importCurrentBill(2).bills).toEqual([]);
});
