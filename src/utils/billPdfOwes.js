// Who owes what in the exported PDF, matching what the screen shows: the
// amounts, and by item what each one is made of
import {
  GRAY,
  LINE,
  amountLine,
  breakable,
  isZero,
  lineCount,
  section,
} from "./billPdfParts";
import { formatMoney } from "./money";
import { summarizeSplit } from "./splitView";

// A row can't split across pages, and pdfmake loses what doesn't fit on one, so
// a long block carries on in another row
const MAX_ROW_LINES = 34;
// The narrowest the item names get, in font sizes
const COLUMN = { emsPerLine: 11, longest: 12, piece: 8 };
const FULL_WIDTH = { emsPerLine: 30, longest: 16, piece: 10 };
const COLUMN_GAP = 24;
const LONGEST_AMOUNT = 13; // characters that still fit in half a page

const small = { color: GRAY, fontSize: 13, lineHeight: 0.9 };

// The smaller lines under a person's amount. They add up to it.
const details = (share, { emsPerLine, longest, piece }) => {
  const items = share.items.map((item) => ({
    lines: lineCount(item.name, emsPerLine),
    node: amountLine(
      [
        breakable(item.name, longest, piece),
        ...(item.sharedWith > 1
          ? [{ text: `, 1/${item.sharedWith}`, noWrap: true }]
          : []),
      ],
      item.amount,
      small
    ),
  }));
  const one = (label, amount) => ({
    lines: 1,
    node: amountLine(label, amount, small),
  });

  const rest = [
    ["Discount", -share.discount],
    ["Tax", share.tax],
    ["Fees", share.fees],
    ["Tip", share.tip],
  ]
    .filter(([, amount]) => !isZero(amount))
    .map(([label, amount]) => one(label, amount));

  return [...(items.length ? items : [one("No items")]), ...rest];
};

// A long block carries on in further rows
const chunk = (lines) => {
  const chunks = [[]];
  let count = 0;
  lines.forEach((line) => {
    if (count > 0 && count + line.lines > MAX_ROW_LINES) {
      chunks.push([]);
      count = 0;
    }
    chunks[chunks.length - 1].push(line);
    count += line.lines;
  });
  return chunks;
};

// One person's blocks: their name and amount, then what it is made of
const personBlocks = (share, lines, { longest, piece }) =>
  chunk(lines).map((part, index) => {
    const name = breakable(share.name, longest, piece);
    const heading =
      index === 0
        ? amountLine(name, share.total, { bold: true, fontSize: 17 })
        : { text: `${name} (continued)`, bold: true, fontSize: 17 };
    return { stack: [heading, ...part.map((line) => line.node)] };
  });

// One enormous name can't fit a page, so then rows have to be able to split
const isOversized = (lines) => lines.some((line) => line.lines > MAX_ROW_LINES);

const sharesOf = ({ rowData, people, splitMode }, bill) =>
  summarizeSplit({ rowData, people, bill, splitMode }).shares;

// Names and amounts, or nothing for fewer than two people. pad is the space
// above and below each.
export const whoOwesWhat = (bill, pad) => {
  if (bill.people.length < 2) return [];
  const rows = sharesOf(bill, bill).flatMap((share) =>
    personBlocks(share, [], FULL_WIDTH).map((block) => [block])
  );
  return [section("Who owes what", rows, { pad })];
};

const amountsFit = (share) =>
  [
    share.total,
    share.discount,
    share.tax,
    share.fees,
    share.tip,
    ...share.items.map((item) => item.amount),
  ].every((amount) => formatMoney(amount || 0).length <= LONGEST_AMOUNT);

// By item: each person's items, then their part of the discount, tax and so on.
// People sit side by side, unless an amount is too long for half a page.
export const eachPersonsItems = (bill) => {
  const shares = sharesOf(bill, bill);
  const columns = shares.every(amountsFit) ? 2 : 1;
  const width = columns === 2 ? COLUMN : FULL_WIDTH;
  const people = shares.map((share) => {
    const lines = details(share, width);
    return {
      blocks: personBlocks(share, lines, width),
      oversized: isOversized(lines),
    };
  });

  // A pair shares a row, and whoever runs long carries on in their own column
  const rows = [];
  for (let i = 0; i < people.length; i += columns) {
    const pair = people.slice(i, i + columns);
    const depth = Math.max(...pair.map((person) => person.blocks.length));
    for (let part = 0; part < depth; part++) {
      rows.push(
        Array.from(
          { length: columns },
          (_, column) => pair[column]?.blocks[part] ?? ""
        )
      );
    }
  }

  const heading = { text: "Each person's items", style: "heading" };
  return {
    table: {
      headerRows: 1,
      keepWithHeaderRows: 1,
      dontBreakRows: !people.some((person) => person.oversized),
      widths: Array(columns).fill("*"),
      body: [
        columns === 1 ? [heading] : [{ ...heading, colSpan: 2 }, ""],
        ...rows,
      ],
    },
    layout: {
      // Above each row of people
      hLineWidth: (i, node) => (i && i < node.table.body.length ? 0.75 : 0),
      vLineWidth: () => 0,
      hLineColor: () => LINE,
      paddingLeft: (i) => (i ? COLUMN_GAP : 0),
      paddingRight: () => 0,
      paddingTop: () => 3,
      paddingBottom: () => 3,
    },
    margin: [0, 0, 0, 6],
  };
};
