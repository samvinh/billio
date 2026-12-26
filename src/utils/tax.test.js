import { STATE_TAX_RATES } from "../config/stateTaxRates";
import { buildBillPdf } from "./billPdf";
import { calculateBill, emptyBill } from "./calculatorUtils";
import { splitByItem } from "./itemSplit";
import {
  changeTaxType,
  chooseState,
  clearedTax,
  isTaxEstimated,
  parseSavedTax,
  rememberRate,
  restoreAverage,
  taxError,
  taxNote,
  typeTaxAmount,
  typeTaxPercentage,
} from "./tax";

const people = ["Alex", "Bo", "Cy", "Dee"].map((name) => ({ id: name, name }));
const rowData = [
  { id: "1", qty: 1, name: "Nachos", price: 14 },
  { id: "2", qty: 1, name: "Burger", price: 18, sharedBy: ["Alex"] },
  { id: "3", qty: 1, name: "Pizza", price: 24, sharedBy: ["Bo", "Cy"] },
  { id: "4", qty: 1, name: "Salad", price: 13, sharedBy: ["Dee"] },
  { id: "5", qty: 3, name: "Beer", price: 7, sharedBy: ["Alex", "Bo", "Cy"] },
];
const start = {
  ...emptyBill,
  rowData,
  people,
  tip: 20,
  tipType: "percentage",
  taxState: "",
  savedTaxRates: {},
};

test("has 51 rates from 0 to 15", () => {
  const rates = Object.values(STATE_TAX_RATES).map((state) => state.rate);
  expect(rates).toHaveLength(51);
  expect(rates.every((rate) => rate >= 0 && rate <= 15)).toBe(true);
  expect(STATE_TAX_RATES.LA).toEqual({ name: "Louisiana", rate: 10.13 });
  expect(STATE_TAX_RATES.OR.rate).toBe(0);
  expect(STATE_TAX_RATES.CA.rate).toBe(9.03);
  expect(STATE_TAX_RATES.NY.rate).toBe(8.54);
  expect(STATE_TAX_RATES.DC.rate).toBe(6);
});

test.each([
  [{ taxPercentage: 8 }],
  [{ taxType: "absolute", taxAmount: 7.2 }],
])("splits the example bill with %p", (tax) => {
  const bill = calculateBill(rowData, { ...start, ...tax });
  expect(bill).toMatchObject({ tax: 7.2, total: 115.2 });
  expect(
    splitByItem({ rowData, people, bill }).map((share) => share.total)
  ).toEqual([36.48, 28.8, 28.8, 21.12]);
});

test("dollar tax is rounded, never negative and ignores the discount", () => {
  const tax = (taxAmount, discountPercentage = 0) =>
    calculateBill(rowData, {
      taxType: "absolute",
      taxAmount,
      discountPercentage,
      taxPercentage: 8,
    }).tax;
  expect(tax(1.005)).toBe(1.01);
  expect(tax(7.2, 50)).toBe(7.2);
  expect(tax(7.2, 100)).toBe(7.2);
  [-3, "", "x", 1e308, undefined].forEach((bad) => expect(tax(bad)).toBe(0));
});

test("dollar shares always add up to the tax", () => {
  for (let cents = 0; cents <= 500; cents++) {
    const bill = calculateBill(rowData, {
      taxType: "absolute",
      taxAmount: cents / 100,
    });
    const shares = splitByItem({ rowData, people, bill });
    expect(
      shares.reduce((sum, share) => sum + Math.round(share.tax * 100), 0)
    ).toBe(cents);
  }
});

test("choosing, typing and going back to the average", () => {
  let bill = chooseState(start, "CA");
  expect(bill).toMatchObject({ taxPercentage: 9.03, taxState: "CA" });
  expect(isTaxEstimated(bill)).toBe(true);
  expect(taxNote(bill)).toBe("Estimated from the state average");

  // Typing the average itself still isn't an estimate
  expect(isTaxEstimated(typeTaxPercentage(bill, "9.03"))).toBe(false);

  bill = typeTaxPercentage(bill, "8.5");
  expect(bill.savedTaxRates).toEqual({});
  expect(taxNote(bill)).toBe("Your rate for California");
  bill = rememberRate(bill);
  expect(bill.savedTaxRates).toEqual({ CA: 8.5 });
  expect(isTaxEstimated(bill)).toBe(false);
  expect(taxNote(bill)).toBe("Your saved rate for California");

  ["", "101", "-1", "abc"].forEach((text) => {
    const next = rememberRate(typeTaxPercentage(bill, text));
    expect(next.savedTaxRates).toEqual({ CA: 8.5 });
    expect(taxError(next)).toBe("Enter a number from 0 to 100");
    expect(calculateBill(rowData, next).tax).toBe(0);
  });

  const blank = chooseState(bill, "");
  expect(blank).toMatchObject({ taxPercentage: 8.5, taxState: "" });
  expect(taxNote(blank)).toBe("Pick a state or type a rate");
  expect(rememberRate(typeTaxPercentage(blank, "5")).savedTaxRates).toEqual({
    CA: 8.5,
  });

  const again = chooseState(chooseState(bill, "NY"), "CA");
  expect(again.taxPercentage).toBe(8.5);
  expect(isTaxEstimated(again)).toBe(false);

  const average = restoreAverage(bill);
  expect(average).toMatchObject({ taxPercentage: 9.03, savedTaxRates: {} });
  expect(isTaxEstimated(average)).toBe(true);
});

test("the blank choice leaves an estimate marked as one", () => {
  const bill = chooseState(chooseState(start, "CA"), "");
  expect(isTaxEstimated(bill)).toBe(true);
  expect(taxNote(bill)).toBe("Pick a state or type a rate");
});

test("switching to dollars and back", () => {
  const percent = chooseState(start, "CA");
  const dollars = changeTaxType(percent, "absolute");
  expect(dollars.taxAmount).toBe(8.13);
  expect(calculateBill(rowData, dollars)).toEqual(
    calculateBill(rowData, percent)
  );
  expect(isTaxEstimated(dollars)).toBe(false);
  expect(taxNote(dollars)).toBe("Exact amount from the receipt");
  expect(taxError(typeTaxAmount(dollars, "-2"))).toBe("Enter 0 or more");
  expect(taxError(typeTaxAmount(dollars, ""))).toBe("Enter 0 or more");

  const back = changeTaxType(typeTaxAmount(dollars, "3"), "percentage");
  expect(back).toEqual({ ...percent, taxAmount: 3 });
  expect(isTaxEstimated(back)).toBe(true);
});

test("cleared tax follows the chosen state", () => {
  expect(clearedTax(start)).toMatchObject({
    taxPercentage: 0,
    taxPercentEstimated: false,
  });
  expect(clearedTax({ taxState: "CA", savedTaxRates: {} })).toMatchObject({
    taxPercentage: 9.03,
    taxPercentEstimated: true,
  });
  expect(
    clearedTax({ taxState: "CA", savedTaxRates: { CA: 7 } })
  ).toMatchObject({ taxPercentage: 7, taxPercentEstimated: false });
});

const parse = (values) => parseSavedTax((key) => values[key] ?? null);

test("reads a bill saved before there were states", () => {
  expect(parse({ taxPercentage: "8.25" })).toEqual({
    taxType: "percentage",
    taxPercentage: 8.25,
    taxAmount: 0,
    taxState: "",
    savedTaxRates: {},
    taxPercentEstimated: false,
  });
});

test.each(["not json", "null", "[1]", "5", '"CA"'])(
  "ignores saved rates of %p",
  (savedTaxRates) => {
    expect(parse({ savedTaxRates }).savedTaxRates).toEqual({});
  }
);

test("falls back from bad saved values", () => {
  const tax = parse({
    taxType: "bogus",
    taxState: "toString",
    taxPercentage: "400",
    taxAmount: "-4",
    taxPercentEstimated: "true",
    savedTaxRates:
      '{"CA":8,"NY":101,"TX":-1,"OR":"5","ZZ":4,"__proto__":3,"WA":null}',
  });
  expect(tax).toEqual({
    taxType: "percentage",
    taxPercentage: 0,
    taxAmount: 0,
    taxState: "",
    savedTaxRates: { CA: 8 },
    taxPercentEstimated: false,
  });
});

test("keeps the saved percent even when it differs from the average", () => {
  const tax = parse({
    taxState: "CA",
    taxPercentage: "8.8",
    taxPercentEstimated: "true",
  });
  expect(tax).toMatchObject({ taxPercentage: 8.8, taxPercentEstimated: true });
});

test.each([
  [true, "Tax (estimated)"],
  [false, "Tax"],
])("labels PDF tax, estimated %p, as %p", (taxEstimated, label) => {
  const { docDefinition } = buildBillPdf(
    {
      ...emptyBill,
      ...calculateBill(rowData, { ...start, taxPercentage: 8 }),
      taxEstimated,
    },
    new Date(2026, 0, 1)
  );
  const totals = docDefinition.content[docDefinition.content.length - 1];
  expect(totals.table.body.map(([cell]) => cell)).toContain(label);
});
