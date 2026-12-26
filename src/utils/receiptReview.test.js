import { calculateBill, emptyBill, lineTotalCents } from "./calculatorUtils";
import {
  billHas,
  createDraft,
  discountPercent,
  planReceipt,
  readDraft,
  readMoney,
  toRow,
} from "./receiptReview";

const cents = (dollars) => Math.round(dollars * 100);

test("reads typed money", () => {
  expect(
    ["", " ", "12", "12.5", "$4.00", "12,5", "1,200.50", "-2.25", ".5"].map(
      readMoney
    )
  ).toEqual([null, null, 1200, 1250, 400, 1250, 120050, -225, 50]);
  ["abc", "1.234", "1.2.3", "-", "99999999"].forEach((text) =>
    expect(readMoney(text)).toBeNaN()
  );
});

test("keeps the unit price when a line divides evenly", () => {
  expect(toRow({ name: "Tacos", qty: 3, cents: 1050 })).toEqual({
    name: "Tacos",
    qty: 3,
    price: 3.5,
  });
  expect(toRow({ name: "Tacos", qty: 3, cents: 1000 })).toEqual({
    name: "3 × Tacos",
    qty: 1,
    price: 10,
  });
  expect(toRow({ name: "", qty: 3, cents: -100 })).toEqual({
    name: "3 × Item",
    qty: 1,
    price: -1,
  });
  expect(toRow({ name: "Coupon", qty: 2, cents: -500 }).price).toBe(-2.5);
});

test("finds a percent only when it gives exactly the discount", () => {
  expect(discountPercent(5000, 500)).toBe(10);
  expect(discountPercent(3000, 1000)).toBe(33.33);
  expect(discountPercent(1000, 1000)).toBe(100);
  expect(discountPercent(100000, 1)).toBeNull(); // too fine for two places
  expect(discountPercent(1000, 1001)).toBeNull();
  expect(discountPercent(0, 100)).toBeNull();
  expect(discountPercent(-500, 100)).toBeNull();
});

test("skips untouched added lines and flags unreadable boxes", () => {
  const draft = createDraft({
    items: [{ name: "Soup", qty: 1, total: 5 }],
    tip: 0,
    discount: 0,
    tax: 0,
  });
  draft.items.push(
    { key: 1, name: "", qty: "1", total: "" },
    { key: 2, name: "Bread", qty: "", total: "" }
  );
  expect(draft).toMatchObject({ tax: "0.00", tip: null, discount: null });
  expect(readDraft(draft)).toMatchObject({
    lines: [
      { name: "Soup", qty: 1, cents: 500 },
      { name: "Bread", qty: 1, cents: 0 },
    ],
    isValid: true,
  });

  draft.items[0] = { ...draft.items[0], qty: "1.5", total: "x" };
  draft.tax = "-1";
  expect(readDraft(draft).errors).toEqual({
    "0.qty": true,
    "0.total": true,
    tax: true,
  });
});

test("cleans up what the reader returns", () => {
  const draft = createDraft({
    items: [{ name: null, qty: 0, total: 1.005 }, null],
    tax: -1,
    total: "12",
  });
  expect(draft.items.map((item) => [item.name, item.qty])).toEqual([
    ["", "1"],
    ["", "1"],
  ]);
  expect(draft).toMatchObject({ tax: null, total: null });
});

test("knows what the bill already has", () => {
  expect(billHas(emptyBill)).toEqual({
    tax: false,
    tip: false,
    discount: false,
    fees: false,
  });
  expect(
    billHas({
      taxType: "percentage",
      taxPercentage: 9.03,
      tip: 18,
      discountPercentage: 5,
      fees: 3,
    })
  ).toEqual({ tax: true, tip: true, discount: true, fees: true });
  expect(billHas({ taxType: "absolute", taxAmount: 0, tip: "" }).tax).toBe(
    false
  );
});

// Many made-up receipts, the same every run
const random = (seed) => () => {
  seed = (seed * 48271) % 2147483647;
  return seed / 2147483647;
};
const between = (next, low, high) =>
  low + Math.floor(next() * (high - low + 1));
const chance = (next, odds) => next() < odds;

const makeValues = (next) => {
  const top = chance(next, 0.2) ? 100000 : 4000;
  const lines = Array.from({ length: between(next, 1, 30) }, (_, i) => {
    const qty = chance(next, 0.6) ? 1 : between(next, 2, 12);
    const amount = chance(next, 0.5)
      ? between(next, 1, top) * qty
      : between(next, 0, top);
    return {
      name: `Item ${i}`,
      qty,
      cents: chance(next, 0.1) ? -between(next, 1, 500) : amount,
    };
  });
  const items = lines.reduce((sum, line) => sum + line.cents, 0);
  const maybe = (odds, low, high) =>
    chance(next, odds) ? between(next, low, high) : null;
  const tax = maybe(0.7, 0, 3000);
  const tip = maybe(0.6, 1, 5000);
  const discount = chance(next, 0.5)
    ? chance(next, 0.5) && items > 10
      ? Math.round(items / 10)
      : between(next, 1, 3000)
    : null;
  const fees = maybe(0.4, 1, 2000);
  const sumCents =
    items + (tax || 0) + (tip || 0) + (fees || 0) - (discount || 0);
  return { lines, tax, tip, discount, fees, sumCents };
};

const emptyWith = (next) => ({
  ...emptyBill,
  // What a bill can hold with no items, such as a state's tax after Clear all
  ...(chance(next, 0.5) && { taxPercentage: 9.03, taxState: "CA" }),
  ...(chance(next, 0.4) && { tip: 18, tipType: "percentage" }),
  ...(chance(next, 0.4) && { discountPercentage: 12.5 }),
  ...(chance(next, 0.3) && { fees: 2.75 }),
});

test("an empty bill's total is the review's, to the cent", () => {
  const next = random(7);
  const seen = { percent: 0, line: 0, uneven: 0 };
  for (let run = 0; run < 5000; run++) {
    const values = makeValues(next);
    const bill = emptyWith(next);
    // Without a figure of its own, the receipt leaves the bill's in place
    const has = billHas(bill);
    const clean = {
      ...bill,
      ...(has.tax && values.tax === null && { taxPercentage: 0 }),
      ...(has.tip && values.tip === null && { tip: 0 }),
      ...(has.discount &&
        values.discount === null && {
          discountPercentage: 0,
        }),
      ...(has.fees && values.fees === null && { fees: 0 }),
    };
    const blank = { id: "z", qty: 1, price: 0 };
    const plan = planReceipt(values, [blank], clean);
    // Through the app's own function, as the screen does
    const total = calculateBill(plan.rows, { ...clean, ...plan.settings });

    expect(cents(total.total)).toBe(values.sumCents);
    expect(cents(plan.after.total)).toBe(values.sumCents);
    expect(cents(total.tax)).toBe(values.tax || 0);
    expect(cents(total.tip)).toBe(values.tip || 0);
    expect(cents(total.fees)).toBe(values.fees || 0);
    plan.rows.slice(0, values.lines.length).forEach((row, i) => {
      expect(lineTotalCents(row)).toBe(values.lines[i].cents);
      expect(Number.isInteger(row.qty)).toBe(true);
    });
    if (plan.discountLine) seen.line++;
    else if (values.discount) seen.percent++;
    if (plan.rows.some((row) => row.name.includes("×"))) seen.uneven++;
  }
  // Every path was taken many times
  Object.values(seen).forEach((count) => expect(count).toBeGreaterThan(300));
});

test("adds exactly the review's total to items already on the bill", () => {
  const next = random(11);
  for (let run = 0; run < 2000; run++) {
    const values = makeValues(next);
    const rows = [
      {
        id: "a",
        qty: between(next, 1, 5),
        price: between(next, 1, 5000) / 100,
      },
    ];
    const plan = planReceipt(values, rows, emptyBill);
    expect(cents(plan.after.total)).toBe(
      lineTotalCents(rows[0]) + values.sumCents
    );
    // A percent would have come off the earlier items too
    if (values.discount) expect(plan.discountLine).toBe(true);
  }
});

test("keeping the bill's own leaves the receipt's out", () => {
  const bill = {
    ...emptyBill,
    taxType: "absolute",
    taxAmount: 1,
    tip: 10,
    tipType: "percentage",
    discountPercentage: 50,
  };
  const values = {
    lines: [{ name: "Pie", qty: 1, cents: 2000 }],
    tax: 200,
    tip: 300,
    discount: 400,
  };
  const kept = planReceipt(values, [], bill, {
    tax: true,
    tip: true,
    discount: true,
  });
  expect(kept.settings).toEqual({});
  expect(kept.after.total).toBe(13); // 20 - 10 + 1 + 2
  const replaced = planReceipt(values, [], bill);
  expect(replaced.settings).toEqual({
    taxType: "absolute",
    taxAmount: 2,
    tipType: "absolute",
    tip: 3,
    discountPercentage: 20,
  });
  expect(replaced.after.total).toBe(21);
  // Keep is ignored for what the bill doesn't have
  expect(
    planReceipt(values, [], emptyBill, { tax: true }).settings.taxAmount
  ).toBe(2);
});

test("lists lines with no price or no name, but not untouched ones", () => {
  const draft = createDraft({
    items: [
      { name: "Soup", qty: 1, total: null },
      { name: "", qty: 1, total: 4 },
      { name: "Water", qty: 1, total: 0 },
    ],
    problems: ["no-items", "no-total"],
  });
  draft.items.push({ key: 3, name: "", qty: "1", total: "" });
  expect(readDraft(draft)).toMatchObject({ noPrice: [0], noName: [1] });
  expect(draft.problems).toEqual(["no-total"]);
});

test("leaves out a total or subtotal below zero", () => {
  expect(createDraft({ total: -5, subtotal: -1 })).toMatchObject({
    total: null,
    subtotal: null,
  });
  expect(createDraft({ total: 0 }).total).toBe(0);
});

test("adds a receipt's fees into one amount, or keeps the bill's", () => {
  const draft = createDraft({
    items: [{ name: "Soup", qty: 1, total: 10 }],
    fees: [
      { name: "Admin Fee (3.00%)", amount: 0.3 },
      { name: "Delivery Fee", amount: 2 },
      { name: "Waived", amount: 0 },
      { name: "Fee", amount: 0 },
    ],
  });
  expect(draft).toMatchObject({
    fees: "2.30",
    feeNames: ["Admin Fee (3.00%)", "Delivery Fee"],
  });
  const values = readDraft(draft);
  expect(values).toMatchObject({ fees: 230, sumCents: 1230 });
  const bill = { ...emptyBill, fees: 1 };
  expect(planReceipt(values, [], bill).after).toMatchObject({
    fees: 2.3,
    total: 12.3,
  });
  expect(planReceipt(values, [], bill, { fees: true }).after).toMatchObject({
    fees: 1,
    total: 11,
  });
  expect(createDraft({ fees: [] }).fees).toBeNull();
  expect(
    createDraft({ fees: [{ name: "Fee", amount: 1 }] }).feeNames
  ).toEqual([]);
});
