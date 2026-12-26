/** @jest-environment node */
// Lays the PDF out for real, as the note relies on what pdfmake records
import { buildBillPdf } from "./billPdf";
import { calculateBill, emptyBill } from "./calculatorUtils";

const pdfMake = require("pdfmake/build/pdfmake");
pdfMake.vfs = require("pdfmake/build/vfs_fonts").pdfMake.vfs;

const DISHES = ["Margherita pizza", "Caesar salad", "House red wine"];

const makeBill = (count, itemCount, splitMode = "item") => {
  const people = Array.from({ length: count }, (_, i) => ({
    id: `${i}`,
    name: `Person ${i}`,
  }));
  const rowData = Array.from({ length: itemCount }, (_, i) => ({
    id: `${i}`,
    qty: i % 3 === 1 ? 3 : 1,
    name: DISHES[i % 3],
    price: 6 + (i % 7),
    ...(i % 2
      ? { sharedBy: [`${i % count}`, `${(i + 1) % count}`] }
      : undefined),
  }));
  const options = {
    discountPercentage: 10,
    taxPercentage: 8,
    tip: 20,
    tipType: "percentage",
    fees: 3,
  };
  return {
    ...emptyBill,
    ...calculateBill(rowData, options),
    rowData,
    people,
    splitDivisor: count,
    splitMode,
  };
};

// Lays it out, and tells which pages there are and which got the note
const layOut = async (bill) => {
  const { docDefinition } = buildBillPdf(bill, new Date(2026, 11, 26));
  const { footer } = docDefinition;
  let pages = 0;
  const noted = [];
  docDefinition.footer = (page, total) => {
    const note = footer?.(page, total) ?? null;
    pages = total;
    if (note) noted.push(page);
    return note;
  };
  await new Promise((done) => pdfMake.createPdf(docDefinition).getBuffer(done));
  return { docDefinition, pages, noted };
};

test.each([
  [4, 9, 2], // about seven lines each
  [14, 16, 4],
  [16, 16, 5],
])(
  "%i people and %i items take %i pages, the summary on one",
  async (count, itemCount, expected) => {
    const { pages, noted } = await layOut(makeBill(count, itemCount));
    expect(pages).toBe(expected);
    expect(noted).toEqual([1]);
  }
);

test("keeps the totals on page 1 under a long title, too", async () => {
  const bill = { ...makeBill(16, 3), billName: "A very long dinner ".repeat(3) };
  expect((await layOut(bill)).noted).toEqual([1]);
});

test("fits an ordinary even split on one page", async () => {
  expect((await layOut(makeBill(4, 9, "even"))).pages).toBe(1);
});

test("notes the details on page 2 when the summary carries on", async () => {
  expect((await layOut(makeBill(30, 3))).noted).toEqual([2]);
});

test("never starts a page with the totals alone", async () => {
  const pageOf = (cell) => cell.positions[0].pageNumber;
  for (let itemCount = 20; itemCount <= 60; itemCount++) {
    const { docDefinition } = await layOut(makeBill(1, itemCount, "even"));
    const { body } = docDefinition.content[1].table;
    const [kept, totals] = body[body.length - 1][0].stack;
    const first = kept.table.body[0][0];
    const last = totals.table.body[totals.table.body.length - 1][0];
    expect(pageOf(last)).toBe(pageOf(first));
  }
}, 30000);
