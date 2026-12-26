import { buildBillPdf } from "./billPdf";
import { calculateBill, emptyBill } from "./calculatorUtils";

const now = new Date(2026, 11, 25, 9, 5, 3);
const bill = {
  ...emptyBill,
  billName: "Dinner/Drinks",
  rowData: [{ id: "a", qty: 1, name: "Pizza", price: 10 }],
  subtotal: 10,
  discount: 0,
  tax: 0,
  tip: 0,
  total: 10,
};

const totalsRows = (overrides) => {
  const { docDefinition } = buildBillPdf({ ...bill, ...overrides }, now);
  const totals = docDefinition.content.find((part) => part.columns?.[1].table);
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

test("lines round half cents the same way the subtotal does", () => {
  const rowData = [
    { id: "a", qty: 1, price: 1.005 },
    { id: "b", qty: "", price: 4 },
  ];
  const { docDefinition } = buildBillPdf({ ...bill, rowData }, now);
  const table = docDefinition.content.find((part) => part.table).table;
  expect(table.body.slice(1).map((item) => item[3])).toEqual([
    "$1.01",
    "$0.00",
  ]);
});

test("shows the tip amount, with the percentage when there is one", () => {
  expect(totalsRows({ tip: 2.5 })[4]).toEqual(["Tip", "$2.50"]);
  expect(
    totalsRows({ tip: 2.5, tipType: "percentage", tipPercentage: 25 })[4]
  ).toEqual(["Tip", "$2.50 (25.00%)"]);
});

test.each([
  [1.5, "1.5"],
  [2, "2"],
  ["2.50", "2.5"],
  [0.1 + 0.2, "0.3"],
  ["", "0"],
  ["x", "0"],
  [undefined, "0"],
])("prints a quantity of %p as %p", (qty, text) => {
  const rowData = [{ id: "a", qty, name: "Tea", price: 2 }];
  const { docDefinition } = buildBillPdf({ ...bill, rowData }, now);
  const table = docDefinition.content.find((part) => part.table).table;
  expect(table.body[1][2]).toBe(text);
});

test("puts the minus sign before the dollar sign", () => {
  const rowData = [{ id: "a", qty: 1, name: "Coupon", price: -5 }];
  const negative = { rowData, subtotal: -5, total: -5, splitDivisor: 2 };
  const { docDefinition } = buildBillPdf({ ...bill, ...negative }, now);
  expect(JSON.stringify(docDefinition)).not.toContain("$-");
  expect(totalsRows(negative)[0]).toEqual(["Subtotal", "-$5.00"]);
  expect(totalsRows(negative).slice(6)).toEqual([["Split 2-ways", "-$2.50"]]);
});

describe("who owes what", () => {
  const people = [
    { id: "a", name: "Alex" },
    { id: "b", name: "Bo" },
    { id: "c", name: "Cy" },
  ];
  const rowData = [
    { id: "1", qty: 1, name: "Pizza", price: 20 },
    { id: "2", qty: 1, name: "Salad", price: 12, sharedBy: ["b"] },
    { id: "3", qty: 1, name: "Wine", price: 18 },
  ];
  const shared = {
    ...bill,
    ...calculateBill(rowData, {
      discountPercentage: 10,
      taxPercentage: 8,
      tip: 20,
      tipType: "percentage",
    }),
    rowData,
    people,
    splitDivisor: 3,
    splitMode: "item",
  };
  const section = (overrides) => {
    const { docDefinition } = buildBillPdf({ ...shared, ...overrides }, now);
    const last = docDefinition.content[docDefinition.content.length - 1];
    return last.table.body;
  };
  const texts = (row) => row.map((cell) => cell.text);
  // A person's name, then "item amount" for each of their items
  const personCell = (row) =>
    row[0].stack.map((line) =>
      line.columns
        ? line.columns
            .map(({ text }) =>
              Array.isArray(text)
                ? text.map((part) => part.text ?? part).join("")
                : text
            )
            .join(" ")
        : line.text
    );

  test("lists each person's total in even mode", () => {
    const body = section({ splitMode: "even" });
    expect(texts(body[1])).toEqual(["Person", "Total"]);
    expect(body.slice(2, -1).map(texts)).toEqual([
      ["Alex", "$19.54"],
      ["Bo", "$19.53"],
      ["Cy", "$19.53"],
    ]);
    expect(body[body.length - 1][1].text).toBe("$58.60");
  });

  test("shows how each total adds up by item", () => {
    const body = section();
    expect(texts(body[1])).toEqual([
      "Person",
      "Items",
      "Discount",
      "Tax",
      "Tip",
      "Owes",
    ]);
    expect(body.slice(2, -1).map((row) => row[0].text)).toEqual([
      "Alex",
      "Bo",
      "Cy",
    ]);
    expect(body.slice(2, -1).map((row) => row[5].text)).toEqual([
      "$14.85",
      "$28.91",
      "$14.84",
    ]);
    expect(texts(body[2]).slice(1)).toEqual([
      "$12.67",
      "-$1.27",
      "$0.91",
      "$2.54",
      "$14.85",
    ]);
    expect(body[body.length - 1][0]).toMatchObject({
      text: "Bill total",
      bold: true,
    });
    expect(body[body.length - 1][5]).toMatchObject({
      text: "$58.60",
      bold: true,
    });
    expect(JSON.stringify(body)).not.toContain("Pizza");
  });

  test("lists each person's items when item costs are shown", () => {
    const body = section({ showItemCosts: true });
    expect(body.slice(2, -1).map(personCell)).toEqual([
      ["Alex", "Pizza 1/3 $6.67", "Wine 1/3 $6.00"],
      ["Bo", "Pizza 1/3 $6.67", "Salad $12.00", "Wine 1/3 $6.00"],
      ["Cy", "Pizza 1/3 $6.66", "Wine 1/3 $6.00"],
    ]);
  });

  test("says when someone had no items", () => {
    const only = rowData.map((row) => ({ ...row, sharedBy: ["a"] }));
    const body = section({ showItemCosts: true, rowData: only });
    expect(personCell(body[3])).toEqual(["Bo", "No items"]);
  });

  test("replaces the split rows", () => {
    expect(totalsRows(shared)).toHaveLength(6);
    const { docDefinition } = buildBillPdf(shared, now);
    expect(JSON.stringify(docDefinition)).not.toContain("Split 3-ways");
  });

  test.each([0, 1])("is left out with %p people", (count) => {
    const { docDefinition } = buildBillPdf(
      { ...shared, people: people.slice(0, count) },
      now
    );
    const text = JSON.stringify(docDefinition);
    expect(text).not.toContain("Who owes what");
    expect(text).toContain("Split 3-ways");
  });

  test("carries a long item list on in another row", () => {
    const many = Array.from({ length: 90 }, (_, i) => ({
      id: `${i}`,
      qty: 1,
      name: "Tea",
      price: 1,
    }));
    const body = section({ showItemCosts: true, rowData: many });
    const names = body.slice(2, -1).map((row) => row[0].stack[0].text);
    expect(names.slice(0, 3)).toEqual([
      "Alex",
      "Alex (continued)",
      "Alex (continued)",
    ]);
    expect(body[3][1]).toBe("");
  });

  const listed = (name) => {
    const rows = [{ id: "1", qty: 1, name, price: 30 }];
    const { docDefinition } = buildBillPdf(
      { ...shared, rowData: rows, showItemCosts: true },
      now
    );
    return docDefinition.content[docDefinition.content.length - 1].table;
  };

  test("only lets rows split when one item is too long for a page", () => {
    expect(listed("Tea").dontBreakRows).toBe(true);
    expect(listed("Very long name ".repeat(100)).dontBreakRows).toBe(false);
  });

  test("leaves ordinary long words whole", () => {
    const body = listed("Extraordinary description").body;
    expect(personCell(body[2])[1]).toBe(
      "Extraordinary description 1/3 $10.00"
    );
  });

  test("lets a very long word break", () => {
    const long = "x".repeat(30);
    const body = section({ people: [{ id: "a", name: long }, people[1]] });
    expect(body[2][0].text).toBe(Array(3).fill("x".repeat(10)).join("\u200B"));
  });
});

test("lists fees after Tax and before Tip, only when there are any", () => {
  expect(totalsRows({ fees: 0 }).map(([label]) => label)).not.toContain(
    "Fees"
  );
  const rows = totalsRows({ fees: 3.42, total: 13.42 });
  expect(rows.slice(3, 6).map(([label]) => label)).toEqual([
    "Tax",
    "Fees",
    "Tip",
  ]);
  expect(rows[4]).toEqual(["Fees", "$3.42"]);
});

test.each([0, 3.42])("gives fees of %p their column by item", (fees) => {
  const people = [
    { id: "p0", name: "Alex" },
    { id: "p1", name: "Bo" },
  ];
  const values = { ...bill, people, splitMode: "item", fees };
  const { docDefinition } = buildBillPdf(
    { ...values, ...calculateBill(values.rowData, values) },
    now
  );
  const { table } = docDefinition.content.slice(-1)[0];
  const headings = table.body[1].map((cell) => cell.text);
  expect(headings).toEqual(
    fees
      ? ["Person", "Items", "Discount", "Tax", "Fees", "Tip", "Owes"]
      : ["Person", "Items", "Discount", "Tax", "Tip", "Owes"]
  );
  table.body.forEach((row) => expect(row).toHaveLength(headings.length));
  expect(table.widths).toHaveLength(headings.length);
  if (fees) expect(table.body[2][4].text).toBe("$1.71");
});
