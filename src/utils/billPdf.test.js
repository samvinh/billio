import { buildBillPdf } from "./billPdf";
import { calculateBill, emptyBill } from "./calculatorUtils";
import { summarizeSplit } from "./splitView";

const now = new Date(2026, 11, 26, 9, 5, 3);
const pizza = { id: "a", qty: 1, name: "Pizza", price: 10 };
const bill = {
  ...emptyBill,
  billName: "Friday dinner",
  rowData: [pizza],
  subtotal: 10,
  discount: 0,
  tax: 0,
  tip: 0,
  total: 10,
};
const build = (change) => buildBillPdf({ ...bill, ...change }, now);

// A node's words, without the marks that let long ones break
const words = (node) => {
  if (node === undefined) return "";
  if (typeof node === "string") return node.replace(/\u200b/g, "");
  if (Array.isArray(node)) return node.map(words).join("");
  if (node.stack) return node.stack.map(words).join(" / ");
  if (node.columns) return node.columns.map(words).filter(Boolean).join(" ");
  return words(node.text);
};
const table = (change, heading) =>
  build(change).docDefinition.content.find(
    (part) => words(part.table?.body[0][0]) === heading
  )?.table;
const banner = (change) =>
  words(build(change).docDefinition.content[0].table.body[0][0]);
// Every totals block, wherever it sits
const findTotals = (node) => {
  if (Array.isArray(node)) return node.flatMap(findTotals);
  if (!node || typeof node !== "object") return [];
  const body = node.table?.body;
  if (body && body.some((row) => words(row[0]) === "Total")) {
    return [body.map((row) => row.map(words))];
  }
  return findTotals([body, node.stack].filter(Boolean));
};
const allTotals = (change) => findTotals(build(change).docDefinition.content);
const totals = (change) => allTotals(change).slice(-1)[0];
// The item rows under a heading, with those kept beside the totals
const itemRows = (change, heading) =>
  table(change, heading)
    .body.slice(1)
    .flatMap((row) => (row[0].stack ? row[0].stack[0].table.body : [row]));
const items = (change) =>
  itemRows(change, "The bill").map((row) => row.map(words));
// Each block of "Who owes what" as its lines
const owed = (change) =>
  table(change, "Who owes what")
    .body.slice(1)
    .map(([cell]) => cell.stack.map(words));

const cents = (text) => Math.round(Number(text.replace("$", "")) * 100);
const amountAt = (line) => cents(line.match(/-?\$[\d.]+$/)[0]);

test("is a US Letter page with the name, date and total on a band", () => {
  const { docDefinition, pdfFilename } = build();
  expect(docDefinition.pageSize).toBe("LETTER");
  expect(banner()).toBe(
    "Billio December 26, 2026 / Friday dinner Total / $10.00"
  );
  expect(pdfFilename).toBe(
    "Friday dinner - Dec 26, 2026 - 9.05 AM - $10.00.pdf"
  );
  const all = JSON.stringify(docDefinition);
  ["BILL SUMMARY", "From:", "To:", "9.05", "Discounted"].forEach((gone) =>
    expect(all).not.toContain(gone)
  );
});

test("titles an unnamed bill after its people", () => {
  const people = [
    { id: "a", name: "Alex" },
    { id: "b", name: "Bo" },
  ];
  expect(banner({ billName: "  " })).toContain("/ Bill Total");
  expect(banner({ billName: "", people })).toContain(
    "/ Bill with Alex and Bo Total"
  );
  expect(build({ billName: "", people }).pdfFilename).toMatch(
    /^Bill with Alex and Bo - /
  );
});

test("shows a quantity only when it isn't 1", () => {
  const rowData = [
    pizza,
    { id: "b", qty: 3, name: "Tea", price: 7 },
    { id: "c", qty: 1.5, price: 2 },
    { id: "d", qty: 0.1 + 0.2, name: "Ham", price: 10 },
    { id: "e", qty: "", name: "Gone", price: 4 },
    { id: "f", qty: 1, name: "Coupon", price: -5 },
    { id: "g", qty: 1, name: "Half", price: 1.005 },
  ];
  expect(items({ rowData })).toEqual([
    ["Pizza", "$10.00"],
    ["Tea   3 × $7.00", "$21.00"],
    ["Unnamed item   1.5 × $2.00", "$3.00"],
    ["Ham   0.3 × $10.00", "$3.00"],
    ["Gone   0 × $4.00", "$0.00"],
    ["Coupon", "-$5.00"],
    ["Half", "$1.01"],
  ]);
});

test("leaves out the totals that are zero", () => {
  expect(totals()).toEqual([
    ["Subtotal", "$10.00"],
    ["Total", "$10.00"],
  ]);
  expect(totals({ subtotal: 0, total: 0, rowData: [] })).toEqual([
    ["Total", "$0.00"],
  ]);
});

test("lists every total, in order", () => {
  const all = {
    discount: 1,
    tax: 2,
    fees: 3,
    tip: 4,
    tipType: "percentage",
    tipPercentage: 20,
    total: 18,
  };
  expect(totals(all)).toEqual([
    ["Subtotal", "$10.00"],
    ["Discount", "-$1.00"],
    ["Tax", "$2.00"],
    ["Fees", "$3.00"],
    ["Tip (20%)", "$4.00"],
    ["Total", "$18.00"],
  ]);
  expect(totals({ tip: 4, taxEstimated: true, tax: 1 }).slice(1, 3)).toEqual([
    ["Tax (estimated)", "$1.00"],
    ["Tip", "$4.00"],
  ]);
});

test("keeps the split lines with fewer than two people", () => {
  expect(totals({ total: 9, splitDivisor: 3 }).slice(2)).toEqual([
    ["Split 3-ways", "$3.00"],
  ]);
  expect(totals({ splitDivisor: 3 }).slice(2)).toEqual([
    ["Split 3-ways", "1 pays $3.34"],
    ["", "2 pay $3.33"],
  ]);
  const one = [{ id: "a", name: "Alex" }];
  expect(table({ people: one, splitDivisor: 3 }, "Who owes what")).toBe(
    undefined
  );
  [1, "", 0].forEach((splitDivisor) =>
    expect(totals({ splitDivisor })).toHaveLength(2)
  );
});

test("puts the minus sign before the dollar sign", () => {
  const negative = {
    rowData: [{ id: "a", qty: 2, name: "Coupon", price: -5 }],
    subtotal: -10,
    total: -10,
    splitDivisor: 3,
  };
  const { docDefinition, pdfFilename } = build(negative);
  expect(JSON.stringify(docDefinition) + pdfFilename).not.toContain("$-");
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
  const options = {
    discountPercentage: 10,
    taxPercentage: 8,
    tip: 20,
    tipType: "percentage",
  };
  const shared = {
    ...calculateBill(rowData, options),
    rowData,
    people,
    splitDivisor: 3,
    splitMode: "item",
  };

  // The footer of each page, as if the details started on page `start`
  const footers = (change, start) => {
    const { content, footer } = build(change).docDefinition;
    content[3].table.body[0][0].positions = [{ pageNumber: start }];
    return Array.from({ length: start + 1 }, (_, i) => words(footer(i + 1) || ""));
  };
  // Every person's block, left to right and then down
  const each = (change) =>
    table(change, "Each person's items")
      .body.slice(1)
      .flat()
      .filter(Boolean)
      .map((cell) => cell.stack.map(words));

  test("shows only names and amounts in even mode, with no details", () => {
    const change = { ...shared, splitMode: "even", showItemCosts: true };
    expect(owed(change)).toEqual([
      ["Alex $19.54"],
      ["Bo $19.53"],
      ["Cy $19.53"],
    ]);
    expect(build(change).docDefinition.footer).toBe(undefined);
    expect(itemRows(change, "The bill")).toHaveLength(3);
    expect(table(change, "Each person's items")).toBe(undefined);
    expect(allTotals(change)).toHaveLength(1);
    expect(JSON.stringify(build(change).docDefinition)).not.toContain(
      "pageBreak"
    );
  });

  test("has a summary with no items on page 1", () => {
    const { content } = build(shared).docDefinition;
    const first = content.slice(0, 3); // band, names, totals
    expect(owed(shared)).toEqual([
      ["Alex $14.85"],
      ["Bo $28.91"],
      ["Cy $14.84"],
    ]);
    ["Pizza", "Salad", "Wine"].forEach((name) =>
      expect(JSON.stringify(first)).not.toContain(name)
    );
    expect(content[3].pageBreak).toBe("before");
  });

  test("notes the details at the foot of the summary's last page", () => {
    const note = "Details on the next page";
    expect(footers(shared, 2)).toEqual([note, "", ""]);
    expect(footers(shared, 3)).toEqual(["", note, "", ""]);
  });

  test.each([true, false])(
    "lists each person's items with the switch %s",
    (showItemCosts) => {
      const [alex, bo] = each({ ...shared, showItemCosts });
      expect(alex).toEqual([
        "Alex $14.85",
        "Pizza, 1/3 $6.67",
        "Wine, 1/3 $6.00",
        "Discount -$1.27",
        "Tax $0.91",
        "Tip $2.54",
      ]);
      expect(bo[2]).toBe("Salad $12.00");
    }
  );

  test("ends the full bill with the same totals as page 1", () => {
    const [first, again, ...more] = allTotals(shared);
    expect(more).toEqual([]);
    expect(again).toEqual(first);
    expect(totals(shared)).toEqual(first);
    expect(first.map(([label]) => label)).toEqual([
      "Subtotal",
      "Discount",
      "Tax",
      "Tip",
      "Total",
    ]);
    expect(itemRows(shared, "The full bill")).toHaveLength(3);
  });

  test("puts people side by side, in reading order", () => {
    const [heading, ...rows] = table(shared, "Each person's items").body;
    expect(words(heading[0])).toBe("Each person's items");
    expect(
      rows.map((row) =>
        row.map((cell) => words(cell && cell.stack[0]).split(" ")[0])
      )
    ).toEqual([
      ["Alex", "Bo"],
      ["Cy", ""],
    ]);
  });

  test("uses one column when an amount is too long for half a page", () => {
    const widths = (price) => {
      const rows = [{ ...pizza, price }];
      const change = {
        ...shared,
        ...calculateBill(rows, options),
        rowData: rows,
      };
      return table(change, "Each person's items").widths;
    };
    expect(widths(9000000)).toEqual(["*", "*"]);
    expect(widths(9000000000)).toEqual(["*"]);
  });

  test("keeps the last items in one row with the totals", () => {
    const body = table(shared, "The full bill").body;
    const [kept, totalsBlock] = body[body.length - 1][0].stack;
    expect(kept.table.body).toHaveLength(3);
    expect(findTotals(totalsBlock)).toHaveLength(1);
  });

  test("tightens page 1 for a big group, up to a point", () => {
    const space = (count) =>
      build({
        ...shared,
        people: Array.from({ length: count }, (_, i) => ({
          id: `${i}`,
          name: `P${i}`,
        })),
      }).docDefinition.content[1].layout.paddingTop();
    expect([4, 9, 17, 30].map(space)).toEqual([7, 7, 7, 7]);
    expect(space(14)).toBeLessThan(7);
    expect(space(16)).toBeLessThan(space(14));
    expect(space(16)).toBeGreaterThanOrEqual(1.5);
  });

  test("says when someone had no items, with no zero lines", () => {
    const only = rowData.map((row) => ({ ...row, sharedBy: ["a"] }));
    const change = {
      ...shared,
      ...calculateBill(only, options),
      rowData: only,
    };
    expect(each(change)[1]).toEqual(["Bo $0.00", "No items"]);
  });

  test("replaces the split rows", () => {
    expect(JSON.stringify(build(shared).docDefinition)).not.toContain(
      "Split 3-ways"
    );
  });

  test("carries a long list on in its own column, losing nothing", () => {
    const many = Array.from({ length: 90 }, (_, i) => ({
      id: `${i}`,
      qty: 1,
      name: `Tea ${i}`,
      price: 1,
    }));
    const change = {
      ...shared,
      ...calculateBill(many, options),
      rowData: many,
      showItemCosts: true,
    };
    const blocks = each(change).filter((block) => /^Alex/.test(block[0]));
    expect(blocks.map((block) => block[0])).toEqual([
      expect.stringMatching(/^Alex \$/),
      "Alex (continued)",
      "Alex (continued)",
    ]);
    const lines = blocks.flatMap((block) => block.slice(1));
    expect(lines.filter((line) => line.startsWith("Tea"))).toHaveLength(90);
    table(change, "Each person's items")
      .body.slice(1)
      .forEach((row) => expect(words(row[0].stack?.[0])).toMatch(/^(Alex|Cy)/));
    expect(lines.slice(-3).map((line) => line.split(" ")[0])).toEqual([
      "Discount",
      "Tax",
      "Tip",
    ]);
    expect(table(change, "Each person's items").dontBreakRows).toBe(true);
  });

  test("only lets rows split when one item is too long for a page", () => {
    const rows = [{ ...pizza, name: "Very long name ".repeat(150) }];
    const change = { ...shared, rowData: rows, showItemCosts: true };
    expect(table(change, "Each person's items").dontBreakRows).toBe(false);
    expect(table(change, "The full bill").dontBreakRows).toBe(false);
  });

  test("lets very long words break", () => {
    const long = "x".repeat(30);
    const change = {
      ...shared,
      billName: long,
      people: [{ id: "a", name: long }, people[1]],
    };
    // Half-width columns break sooner
    const broken = (piece, times) =>
      Array(times).fill("x".repeat(piece)).join("\u200B");
    const text = JSON.stringify(build(change).docDefinition.content);
    expect(text.split(broken(10, 3))).toHaveLength(3); // band, summary
    expect(text).toContain(`${broken(8, 3)}\u200Bxxxxxx`); // details
  });

  test("lines always add up to the amount owed", () => {
    let seed = 5;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const upTo = (n) => Math.floor(random() * (n + 1));
    const some = (max) => (random() < 0.4 ? 0 : upTo(max) / 100);
    for (let run = 0; run < 600; run++) {
      const group = Array.from({ length: 2 + upTo(5) }, (_, i) => ({
        id: `p${i}`,
        name: `Person ${i}`,
      }));
      const rows = Array.from({ length: upTo(9) }, (_, i) => ({
        id: `${i}`,
        qty: [1, 2, 3, 1.5][upTo(3)],
        name: `Dish ${i}`,
        price: (random() < 0.1 ? -1 : 1) * some(100000),
        sharedBy: group.map((p) => p.id).filter(() => random() < 0.4),
      }));
      const amounts = calculateBill(rows, {
        discountPercentage: some(5000),
        taxType: "absolute",
        taxAmount: some(5000),
        tip: some(5000),
        fees: some(5000),
      });
      const splitMode = random() < 0.3 ? "even" : "item";
      const change = {
        ...amounts,
        rowData: rows,
        people: group,
        splitMode,
        showItemCosts: random() < 0.5,
      };
      const { shares } = summarizeSplit({
        rowData: rows,
        people: group,
        bill: amounts,
        splitMode,
      });
      const summary = owed(change);
      const blocks = splitMode === "item" ? each(change) : summary;
      // Small bills, so nobody's block carries on
      expect(blocks).toHaveLength(group.length);
      expect(summary).toEqual(blocks.map(([heading]) => [heading]));
      const [first, again = first] = allTotals(change);
      expect(again).toEqual(first);
      blocks.forEach(([heading, ...lines], i) => {
        expect(heading.startsWith(`Person ${i} `)).toBe(true);
        expect(amountAt(heading)).toBe(Math.round(shares[i].total * 100));
        if (splitMode === "even") return expect(lines).toEqual([]);
        const sum = lines
          .filter((line) => line !== "No items")
          .reduce((all, line) => all + amountAt(line), 0);
        expect(sum).toBe(amountAt(heading));
        lines
          .filter((line) => /^(Discount|Tax|Fees|Tip) /.test(line))
          .forEach((line) => expect(amountAt(line)).not.toBe(0));
      });
    }
  });
});
