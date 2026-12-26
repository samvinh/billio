import { buildBillPdf } from "./billPdf";
import { emptyBill } from "./calculatorUtils";

const now = new Date(2026, 11, 25, 9, 5, 3);
const bill = {
  ...emptyBill,
  billName: "Dinner/Drinks",
  rowData: [{ id: "a", qty: 1, name: "Pizza", price: 10 }],
  subtotal: 10,
  total: 10,
};

const totalsRows = (overrides) => {
  const { docDefinition } = buildBillPdf({ ...bill, ...overrides }, now);
  const totals = docDefinition.content[docDefinition.content.length - 1];
  return totals.columns[1].table.body;
};

test("names the file after the bill and the date", () => {
  expect(buildBillPdf(bill, now).pdfFilename).toBe(
    "Bill_Dinner-Drinks_2026-12-25_09-05-03.pdf"
  );
});

test.each([1, "", 0])("adds no split rows when the split is %p", (divisor) => {
  const rows = totalsRows({ splitDivisor: divisor });
  expect(rows).toHaveLength(6);
  expect(rows[5][0]).toEqual({ text: "Total", bold: true });
});

test("shows one share after Total for an even split", () => {
  expect(totalsRows({ total: 9, splitDivisor: 3 }).slice(6)).toEqual([
    ["Split 3-ways", "$3.00"],
  ]);
});

test("shows who pays what after Total for an uneven split", () => {
  expect(totalsRows({ splitDivisor: 3 }).slice(6)).toEqual([
    ["Split 3-ways", "1 pays $3.34"],
    ["", "2 pay $3.33"],
  ]);
});
