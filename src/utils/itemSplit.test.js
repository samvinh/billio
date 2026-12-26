/* global BigInt */
import { calculateBill } from "./calculatorUtils";
import { splitByItem } from "./itemSplit";

const cents = (dollars) => Math.round(dollars * 100);
const sumOf = (list, key) =>
  list.reduce((total, entry) => total + cents(entry[key]), 0);
const PARTS = ["subtotal", "discount", "tax", "tip", "fees", "total"];

const people = (count) =>
  Array.from({ length: count }, (_, i) => ({ id: `p${i}`, name: `P${i}` }));
const [alex, bo, cy] = [
  { id: "alex", name: "Alex" },
  { id: "bo", name: "Bo" },
  { id: "cy", name: "Cy" },
];
const trio = [alex, bo, cy];
const item = (id, price, sharedBy, qty = 1) => ({
  id,
  qty,
  name: id,
  price,
  sharedBy,
});

const split = (rowData, diners = trio, options = {}) => {
  const bill = calculateBill(rowData, options);
  return { bill, result: splitByItem({ rowData, people: diners, bill }) };
};

const column = (result, key) => result.map((person) => person[key]);

// The line total in cents, worked out here with integers only
const expectedLine = ({ qty, price }) => {
  const product = Math.round(qty * 100) * Math.round(price * 100);
  const rounded = Math.floor((Math.abs(product) + 50) / 100);
  return product < 0 && rounded ? -rounded : rounded;
};

// Every rule the result must satisfy; returns a list of what broke
const brokenRules = (rowData, diners, bill, result) => {
  const broken = [];
  const check = (ok, rule) => ok || broken.push(rule);
  check(result.length === diners.length, "one entry per person");

  const rows = rowData.filter((row) => row.price !== undefined);
  rows.forEach((row) => {
    const shares = result.flatMap((person) =>
      person.items.filter((entry) => entry.rowId === row.id)
    );
    const amounts = shares.map((share) => cents(share.amount));
    const listed = diners.filter((p) => (row.sharedBy || []).includes(p.id));
    const count = listed.length || diners.length;
    check(shares.length === count, "right number of sharers");
    check(shares.every((s) => s.sharedWith === count), "sharedWith");
    check(sumOf(shares, "amount") === expectedLine(row), "item adds up");
    check(Math.max(...amounts) - Math.min(...amounts) <= 1, "within 1 cent");
  });

  const lines = rows.reduce((total, row) => total + expectedLine(row), 0);
  check(cents(bill.subtotal) === lines, "bill subtotal is the lines");
  PARTS.forEach((part) =>
    check(sumOf(result, part) === cents(bill[part]), `${part} adds up`)
  );

  let weights = result.map((p) => BigInt(Math.max(cents(p.subtotal), 0)));
  const none = weights.every((weight) => weight === BigInt(0));
  if (none) weights = weights.map(() => BigInt(1));
  const whole = weights.reduce((a, b) => a + b, BigInt(0));

  result.forEach((person, index) => {
    check(sumOf(person.items, "amount") === cents(person.subtotal), "items");
    check(
      cents(person.total) ===
        cents(person.subtotal) -
          cents(person.discount) +
          cents(person.tax) +
          cents(person.tip) +
          cents(person.fees),
      "person total"
    );
    ["discount", "tax", "tip", "fees"].forEach((part) => {
      // less than 1 cent from the exact proportion
      const gap =
        BigInt(cents(person[part])) * whole -
        BigInt(cents(bill[part])) * weights[index];
      check((gap < 0 ? -gap : gap) < whole, `${part} is proportional`);
    });

    const amounts = [
      ...PARTS.map((part) => person[part]),
      ...person.items.map((entry) => entry.amount),
    ];
    check(
      amounts.every((a) => !Object.is(a, -0) && a === cents(a) / 100),
      "whole cents, no -0"
    );
  });

  return broken;
};

const expectRules = (rowData, diners = trio, options = {}) => {
  const { bill, result } = split(rowData, diners, options);
  expect(brokenRules(rowData, diners, bill, result)).toEqual([]);
  return { bill, result };
};

const usual = {
  discountPercentage: 10,
  taxPercentage: 8,
  tip: 20,
  tipType: "percentage",
};

describe("worked examples", () => {
  const rows = (pizza, salad, wine) => [
    item("Pizza", 20, pizza),
    item("Salad", 12, salad),
    item("Wine", 18, wine),
  ];

  test("own items plus a shared one", () => {
    const { bill, result } = expectRules(
      rows(["alex"], ["bo"], []),
      trio,
      usual
    );
    expect(bill).toEqual({
      subtotal: 50,
      discount: 5,
      tax: 3.6,
      tip: 10,
      fees: 0,
      total: 58.6,
    });
    expect(column(result, "subtotal")).toEqual([26, 18, 6]);
    expect(column(result, "discount")).toEqual([2.6, 1.8, 0.6]);
    expect(column(result, "tax")).toEqual([1.87, 1.3, 0.43]);
    expect(column(result, "tip")).toEqual([5.2, 3.6, 1.2]);
    expect(column(result, "total")).toEqual([30.47, 21.1, 7.03]);
    expect(result[0].items).toEqual([
      { rowId: "Pizza", name: "Pizza", sharedWith: 1, amount: 20 },
      { rowId: "Wine", name: "Wine", sharedWith: 3, amount: 6 },
    ]);
  });

  test("shared items with an odd cent", () => {
    const { result } = expectRules(rows([], ["bo"], []), trio, usual);
    expect(result.map((p) => p.items[0].amount)).toEqual([6.67, 6.67, 6.66]);
    expect(column(result, "subtotal")).toEqual([12.67, 24.67, 12.66]);
    expect(column(result, "total")).toEqual([14.85, 28.91, 14.84]);
  });
});

test("returns nothing when there are no people", () => {
  expect(split([item("a", 5)], []).result).toEqual([]);
});

test("one person pays the whole bill", () => {
  const { bill, result } = expectRules(
    [item("a", 9.99), item("b", 3.33, ["alex"])],
    [alex],
    usual
  );
  PARTS.forEach((part) => expect(result[0][part]).toBe(bill[part]));
});

test("unknown ids are ignored and duplicates count once", () => {
  const { result } = expectRules([
    item("a", 9, ["ghost"]),
    item("b", 8, ["bo", "bo", "ghost", "cy"]),
  ]);
  expect(column(result, "subtotal")).toEqual([3, 7, 7]);
});

test("free items are listed and blank rows are not", () => {
  const rows = [
    item("free", 0, ["bo"]),
    { id: "blank" },
    { id: "no price", qty: 1 },
    { id: "new row", qty: 1, price: 0 },
  ];
  const { result } = split(rows);
  expect(result[1].items.map((entry) => entry.rowId)).toEqual([
    "free",
    "new row",
  ]);
  expect(result[1].items[0]).toMatchObject({ sharedWith: 1, amount: 0 });
  expect(result[1].items[1].name).toBe("");
});

test("shares a dollar tip equally when there are no items", () => {
  const { result } = expectRules([], trio, { tip: 10 });
  expect(column(result, "total")).toEqual([3.34, 3.33, 3.33]);
});

test("handles a quantity of 1.5", () => {
  const { result } = expectRules([item("a", 3.35, [], 1.5)]);
  expect(column(result, "subtotal")).toEqual([1.68, 1.68, 1.67]);
});

test("a 100% discount takes the bill to the tip alone", () => {
  const { bill, result } = expectRules(
    [item("a", 10, ["alex"]), item("b", 5.01)],
    trio,
    { ...usual, discountPercentage: 100 }
  );
  expect(column(result, "discount")).toEqual(column(result, "subtotal"));
  expect(sumOf(result, "total")).toBe(cents(bill.tip));
});

test("shares a coupon between everyone", () => {
  const { result } = expectRules(
    [item("a", 20, ["alex"]), item("b", 10, ["bo"]), item("coupon", -5)],
    trio,
    usual
  );
  expect(column(result, "subtotal")).toEqual([18.34, 8.33, -1.67]);
  expect(result[2]).toMatchObject({ discount: 0, tax: 0, tip: 0 });
});

test("a coupon can take one person's subtotal below zero", () => {
  const { result } = expectRules(
    [item("a", 20, ["alex"]), item("coupon", -5, ["bo"])],
    trio,
    usual
  );
  expect(column(result, "subtotal")).toEqual([20, -5, 0]);
  expect(column(result, "tip")).toEqual([3, 0, 0]);
  expect(result[1].total).toBe(-5);
});

test("handles coupons worth more than the items", () => {
  expectRules([item("a", 5, ["alex"]), item("c", -20)], trio, usual);
  expectRules([item("c", -0.01)], trio, { ...usual, tip: -1 });
});

test("takes turns with odd cents over identical items", () => {
  const rows = ["a", "b", "c"].map((id) => item(id, 10));
  const { result } = expectRules(rows);
  expect(column(result, "subtotal")).toEqual([10, 10, 10]);
  expect(result[0].items.map((entry) => entry.amount)).toEqual([
    3.34, 3.33, 3.33,
  ]);
});

test("odd cents stay fair across different group sizes", () => {
  const rows = Array.from({ length: 600 }, (_, i) =>
    item(`i${i}`, 0.01, i % 2 ? ["alex", "bo"] : [])
  );
  const { result } = expectRules(rows);
  // exact shares are 250, 250 and 100 cents
  expect(column(result, "subtotal")).toEqual([2.5, 2.5, 1]);
});

test("stays exact for a $10,000,000 bill and 50 people", () => {
  const diners = people(50);
  const rows = diners.map((p, i) =>
    item(`i${i}`, i ? 200000 : 199999.99, [p.id])
  );
  rows.push(item("penny", 0.01));
  const options = { ...usual, taxPercentage: 9.875, tip: 33.33 };
  const { bill } = expectRules(rows, diners, options);
  expect(bill.subtotal).toBe(10000000);
});

test("stays exact for many large shared items", () => {
  const rows = Array.from({ length: 1000 }, (_, i) =>
    item(`i${i}`, 9999.99, people(1 + (i % 50)).map((p) => p.id))
  );
  expectRules(rows, people(50), usual);
});

test("shares a fee by what each person ordered", () => {
  const diners = people(7);
  const rows = [7, 3, 10, 34, 25, 17, 18].map((price, i) =>
    item(`i${i}`, price, [diners[i].id])
  );
  const options = { taxType: "absolute", taxAmount: 7.11, fees: 3.42 };
  const { bill, result } = expectRules(rows, diners, options);
  expect(bill).toMatchObject({ subtotal: 114, total: 124.53 });
  // The $3.00 drink pays 9 cents, not a seventh
  expect(column(result, "fees")).toEqual([
    0.21, 0.09, 0.3, 1.02, 0.75, 0.51, 0.54,
  ]);
  expect(column(result, "tax")).toEqual([
    0.44, 0.19, 0.62, 2.12, 1.56, 1.06, 1.12,
  ]);
});

test("shares a fee evenly when nobody has any items", () => {
  const { result } = expectRules([], trio, { fees: 1 });
  expect(column(result, "fees")).toEqual([0.34, 0.33, 0.33]);
  expect(column(result, "total")).toEqual([0.34, 0.33, 0.33]);
});

test("keeps every rule over 5,000 random bills", () => {
  let seed = 12345;
  const random = () => {
    // mulberry32
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const upTo = (max) => Math.floor(random() * (max + 1));
  const pick = (list) => list[upTo(list.length - 1)];
  const failures = [];

  for (let run = 0; run < 5000; run++) {
    const diners = people(1 + upTo(run % 100 ? 7 : 49));
    const ids = [...diners.map((p) => p.id), "ghost"];
    const top = pick([5, 100, 5000, 100000000]); // largest price in cents
    const rows = Array.from({ length: upTo(8) }, (_, i) =>
      item(
        `r${i}`,
        (random() < 0.15 ? -upTo(top) : upTo(top)) / 100,
        random() < 0.3 ? undefined : ids.filter(() => random() < 0.4),
        pick([0, 1, 1, 1, 2, 3, 0.5, 1.5, 1.15, 0.25])
      )
    ).map((row) => (top > 5000 && row.qty > 1 ? { ...row, qty: 1 } : row));
    const options = {
      discountPercentage: pick(["", 0, 10, 33.33, 100, 150]),
      taxPercentage: pick(["", 0, 8.25, 9.875, 20]),
      tip: pick(["", 0, 0.01, 1.005, 15, 18.5, 1000]),
      tipType: pick(["absolute", "percentage"]),
      fees: pick(["", 0, 0.01, 3.42, 25, 1234.57]),
    };

    const { bill, result } = split(rows, diners, options);
    const broken = brokenRules(rows, diners, bill, result);
    if (broken.length) failures.push({ run, broken });
    if (run % 500 === 0) {
      expect(split(rows, diners, options).result).toEqual(result);
    }
  }

  expect(failures.slice(0, 5)).toEqual([]);
});
