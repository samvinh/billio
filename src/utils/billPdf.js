import { format } from "date-fns";
import {
  calculateSplitShares,
  describeShare,
  lineTotalCents,
  toNumber,
} from "./calculatorUtils";
import { formatMoney } from "./money";
import { billTitle, pdfFileName } from "./billPdfName";
import { eachPersonsItems, whoOwesWhat } from "./billPdfOwes";
import {
  GRAY,
  TEAL,
  amountCell,
  breakable,
  isZero,
  lineCount,
} from "./billPdfParts";

const PAGE_MARGIN = 40;
const DARK = "#1f2f29";

// The drawing in public/billio-symbol.svg, written out without <use>
const RECEIPT =
  "M25 19a4 4 0 0 1 4-4H71a4 4 0 0 1 4 4V79l-5 6-5-6-5 6-5-6-5 6-5-6-5 6-5-6-5 6-5-6-5 6-5-6Z";
const bar = (x, y, width, height, rx, fill) =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${rx}" fill="${fill}"/>`;
const ICON = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="11.18 8.81 81.85 81.85">',
  '<g transform="translate(5 -1) rotate(14 50 80) translate(8 8) scale(.84)">',
  `<path d="${RECEIPT}" fill="#2ed2bd"/></g>`,
  '<g transform="translate(-9 -1) rotate(-5 50 80) translate(8 8) scale(.84)">',
  `<path d="${RECEIPT}" fill="#ffffff"/>`,
  bar(33, 24, 34, 5.5, 2.7, "#1c3029"),
  bar(33, 35, 25, 5.5, 2.7, "#1c3029"),
  bar(33, 46, 30, 5.5, 2.7, "#1c3029"),
  bar(47, 60, 20, 9, 3, "#0f9c8b"),
  "</g></svg>",
].join("");

// The quantity as entered, without float noise
const quantityText = (qty) =>
  String(Number((isNaN(qty) ? 0 : toNumber(qty)).toPrecision(15)));

// The dark band across the top of the first page: a one-cell table that reaches
// past the page margins
const band = (title, date, total) => ({
  table: {
    widths: ["*"],
    body: [
      [
        {
          fillColor: DARK,
          color: "#ffffff",
          stack: [
            {
              columns: [
                { width: 24, svg: ICON, fit: [24, 24] },
                {
                  width: "*",
                  text: "Billio",
                  fontSize: 17,
                  bold: true,
                  margin: [0, 2, 0, 0],
                },
                {
                  width: "auto",
                  text: date,
                  fontSize: 13,
                  color: "#d5e3de",
                  margin: [0, 5, 0, 0],
                },
              ],
              columnGap: 8,
              margin: [0, 0, 0, 18],
            },
            {
              columns: [
                {
                  width: "*",
                  text: breakable(title, 14, 10),
                  fontSize: 28,
                  bold: true,
                  lineHeight: 0.95,
                },
                {
                  width: "auto",
                  stack: [
                    { text: "Total", fontSize: 13, alignment: "right" },
                    amountCell(total, {
                      fontSize: 32,
                      bold: true,
                      color: "#5fe0cf",
                    }),
                  ],
                },
              ],
              columnGap: 24,
            },
          ],
        },
      ],
    ],
  },
  layout: {
    hLineWidth: () => 0,
    vLineWidth: () => 0,
    paddingLeft: () => PAGE_MARGIN,
    paddingRight: () => PAGE_MARGIN,
    paddingTop: () => 26,
    paddingBottom: () => 22,
  },
  margin: [-PAGE_MARGIN, -PAGE_MARGIN, -PAGE_MARGIN, 24],
});

// Each item with its line total, and how many after the name when it isn't one
const itemRow = (item) => {
  const name = item.name ? String(item.name) : "Unnamed item";
  const quantity = quantityText(item.qty);
  return [
    {
      text: [
        breakable(name, 20, 16),
        ...(quantity === "1"
          ? []
          : [
              {
                text: `   ${quantity} × ${formatMoney(toNumber(item.price))}`,
                color: GRAY,
                fontSize: 12,
              },
            ]),
      ],
    },
    amountCell((lineTotalCents(item) ?? 0) / 100),
  ];
};

// Rows listing who pays what, or none when the bill isn't split
const splitRows = (total, splitDivisor) => {
  if (splitDivisor <= 1) return [];
  const shares = calculateSplitShares(total, splitDivisor);
  return shares.map((share, index) => [
    index === 0 ? `Split ${splitDivisor}-ways` : "",
    shares.length === 1
      ? formatMoney(share.amount)
      : describeShare(share).replace("$-", "-$"),
  ]);
};

// Subtotal to Total, leaving out what is zero, then any split lines
const totals = (bill, splits) => {
  const { subtotal, discount, tax, fees = 0, tip, total } = bill;
  const percent =
    bill.tipType === "percentage"
      ? ` (${Number(toNumber(bill.tipPercentage).toPrecision(15))}%)`
      : "";
  const parts = [
    ["Subtotal", subtotal],
    ["Discount", -discount],
    [bill.taxEstimated ? "Tax (estimated)" : "Tax", tax],
    ["Fees", fees],
    [`Tip${percent}`, tip],
  ].filter(([, amount]) => !isZero(amount));
  const bold = { bold: true, fontSize: 18 };
  const body = [
    ...parts.map(([label, amount]) => [label, amountCell(amount)]),
    [{ text: "Total", ...bold }, amountCell(total, bold)],
    ...splits.map(([label, text]) => [
      { text: label, color: GRAY },
      { text, color: GRAY, alignment: "right", noWrap: true },
    ]),
  ];
  return {
    unbreakable: true,
    table: { widths: ["*", "auto"], body },
    layout: {
      // Above everything, and above Total
      hLineWidth: (i) => (i === 0 || i === parts.length ? 1 : 0),
      vLineWidth: () => 0,
      hLineColor: () => DARK,
      paddingLeft: (i) => (i ? 12 : 0),
      paddingRight: () => 0,
      paddingTop: (i) => (i === 0 ? 5 : 1),
      paddingBottom: () => 1,
    },
  };
};

// "Details on the next page", at the foot of the page the summary ends on. Only
// the layout knows which page that is. pdfmake records on each node where it
// put it, before it draws the footers.
const detailsNote = (heading) => (page) =>
  page === heading.positions?.[0]?.pageNumber - 1
    ? {
        text: "Details on the next page",
        fontSize: 11,
        color: GRAY,
        alignment: "center",
        margin: [0, 10, 0, 0],
      }
    : null;

const KEPT_ITEMS = 3; // items that move with the totals to a new page
const KEPT_LINES = 12;

const nameLines = (item) => lineCount(String(item.name ?? ""), 24);

// How many of the last items can share an unsplittable row with the totals
const keptWithTotals = (rowData) => {
  let count = 0;
  let lines = 0;
  while (count < Math.min(KEPT_ITEMS, rowData.length)) {
    lines += nameLines(rowData[rowData.length - 1 - count]);
    if (lines > KEPT_LINES) break;
    count += 1;
  }
  return count;
};

// No lines between items, and little space
const itemLayout = (tail) => ({
  hLineWidth: () => 0,
  vLineWidth: () => 0,
  paddingLeft: (i) => (i ? 12 : 0),
  paddingRight: () => 0,
  paddingTop: (i, node) =>
    tail && i === node.table.body.length - 1 ? 0 : 0.5,
  paddingBottom: (i, node) =>
    tail && i === node.table.body.length - 1 ? 0 : 0.5,
});

// Every item under its heading, then the totals. The last items and the totals
// are one row, so the totals don't start a page by themselves.
const itemSection = (heading, rowData, totalsBlock) => {
  const title = { text: heading, style: "heading" };
  if (!rowData.length) {
    return [{ ...title, margin: [0, 0, 0, 7] }, totalsBlock];
  }
  const rows = rowData.map(itemRow);
  const kept = keptWithTotals(rowData);
  const table = (body) => ({ widths: ["*", "auto"], body });
  const last = kept && {
    colSpan: 2,
    stack: [
      { table: table(rows.slice(-kept)), layout: itemLayout() },
      { ...totalsBlock, unbreakable: false, margin: [0, 6, 0, 0] },
    ],
  };
  const items = {
    table: {
      ...table([
        [{ ...title, colSpan: 2 }, ""],
        ...rows.slice(0, rows.length - kept),
        ...(last ? [[last, ""]] : []),
      ]),
      headerRows: 1,
      keepWithHeaderRows: 1,
      // One enormous name can't fit a page, so then rows have to be able to split
      dontBreakRows: !rowData.some((item) => nameLines(item) > 30),
    },
    layout: itemLayout(Boolean(last)),
  };
  // A last name too long to keep with them
  return last ? [items] : [items, totalsBlock];
};

// Space above and below each name on page 1. A bigger group gets less, so the
// totals stay under it. Past MOST_TIGHTENED the list carries on instead.
const MOST_TIGHTENED = 16;
const summaryPad = (count, title) => {
  if (count > MOST_TIGHTENED) return 7;
  const room = 405 - 31 * (lineCount(title, 15) - 1); // points for the rows
  return Math.max(1.5, Math.min(7, Math.floor(room / count - 20) / 2));
};

// Build the exported PDF's file name and contents. The amounts, tip included,
// are dollars from calculateBill; tipPercentage is only shown.
export const buildBillPdf = (bill, now) => {
  const { total, rowData, people } = bill;
  const title = billTitle(bill.billName, people);
  const splitDivisor = toNumber(bill.splitDivisor, 1);
  // With two or more people, their own section replaces the split rows
  const byItem = people.length >= 2 && bill.splitMode === "item";
  const owes = whoOwesWhat(
    bill,
    byItem ? summaryPad(people.length, title) : 7
  );
  const splits = owes.length ? [] : splitRows(total, splitDivisor);

  // By item: a summary on page 1, then everything it is made of
  const each = byItem && { ...eachPersonsItems(bill), pageBreak: "before" };
  const content = byItem
    ? [
        ...owes,
        totals(bill, []),
        each,
        ...itemSection("The full bill", rowData, totals(bill, [])),
      ]
    : [...owes, ...itemSection("The bill", rowData, totals(bill, splits))];

  const docDefinition = {
    pageSize: "LETTER",
    pageMargins: [PAGE_MARGIN, PAGE_MARGIN, PAGE_MARGIN, PAGE_MARGIN],
    info: { title },
    ...(byItem && { footer: detailsNote(each.table.body[0][0]) }),
    content: [
      band(title, format(now, "MMMM d, yyyy"), total),
      ...content,
    ],
    defaultStyle: { fontSize: 15 },
    styles: {
      heading: { fontSize: 13, bold: true, color: TEAL },
    },
  };

  return { pdfFilename: pdfFileName(bill, now), docDefinition };
};
