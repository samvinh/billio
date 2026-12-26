// The "Who owes what" part of the exported PDF, matching what the screen shows
import {
  GRAY,
  amountLine,
  breakable,
  isZero,
  lineCount,
  section,
} from "./billPdfParts";
import { summarizeSplit } from "./splitView";

// A row can't split across pages, and pdfmake loses what doesn't fit on one, so
// a long block carries on in another row
const MAX_ROW_LINES = 34;
const LINE_EMS = 30; // the narrowest the item names get, in font sizes

const small = { color: GRAY, fontSize: 13, margin: [0, 3, 0, 0] };

// The smaller lines under a person's amount. By item they add up to it.
const details = (share, showItemCosts) => {
  const items = share.items.map((item) => ({
    lines: lineCount(item.name, LINE_EMS),
    node: amountLine(
      [
        breakable(item.name),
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

  let first = [one("Items", share.subtotal)];
  if (showItemCosts) first = items.length ? items : [one("No items")];

  const rest = [
    ["Discount", -share.discount],
    ["Tax", share.tax],
    ["Fees", share.fees],
    ["Tip", share.tip],
  ]
    .filter(([, amount]) => !isZero(amount))
    .map(([label, amount]) => one(label, amount));

  return [...first, ...rest];
};

// A block too long for one page anyway starts in the room under the band
const chunk = (lines, room) => {
  const long = lines.reduce((sum, line) => sum + line.lines, 0) > MAX_ROW_LINES;
  const chunks = [[]];
  let count = 0;
  lines.forEach((line) => {
    const max = long && chunks.length === 1 ? room : MAX_ROW_LINES;
    if (count > 0 && count + line.lines > max) {
      chunks.push([]);
      count = 0;
    }
    chunks[chunks.length - 1].push(line);
    count += line.lines;
  });
  return chunks;
};

// One person's rows: their name and amount, then what it is made of
const personRows = (share, lines, room) =>
  chunk(lines, room).map((part, index) => {
    const name = breakable(share.name);
    const heading =
      index === 0
        ? amountLine(name, share.total, { bold: true, fontSize: 17 })
        : { text: `${name} (continued)`, bold: true, fontSize: 17 };
    return [{ stack: [heading, ...part.map((line) => line.node)] }];
  });

// The section's content, or nothing for fewer than two people. firstRoom is
// how many lines fit on page 1.
export const whoOwesWhat = (bill, firstRoom = MAX_ROW_LINES) => {
  const { rowData, people, splitMode, showItemCosts } = bill;
  if (people.length < 2) return [];

  const { shares } = summarizeSplit({ rowData, people, bill, splitMode });
  const blocks = shares.map((share) => ({
    share,
    lines: splitMode === "item" ? details(share, showItemCosts) : [],
  }));

  // One enormous name can't fit a page, so then rows have to be able to split
  const oversized = blocks.some((block) =>
    block.lines.some((line) => line.lines > MAX_ROW_LINES)
  );

  return [
    section(
      "Who owes what",
      blocks.flatMap(({ share, lines }, index) =>
        personRows(share, lines, index ? MAX_ROW_LINES : firstRoom)
      ),
      { keepRows: !oversized }
    ),
  ];
};
