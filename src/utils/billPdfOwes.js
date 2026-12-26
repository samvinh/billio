// The "Who owes what" part of the exported PDF, matching what the screen shows
import { formatMoney } from "./money";
import { summarizeSplit } from "./splitView";

// A row can't split across pages, and pdfmake loses what doesn't fit on one, so
// a long item list carries on in another row. Line counts err on the high side.
const MAX_ROW_LINES = 40;
const LINE_EMS = 9; // the narrowest the item names get, in font sizes
const FEE_LINE_EMS = 6; // the same beside a Fees column

// pdfmake sizes a column to fit its longest word, so mark places where a very
// long one may break (zero-width spaces). Ordinary words are left whole.
export const breakable = (text, longest = 16, length = 10) =>
  String(text).replace(/\S+/g, (word) => {
    const chars = Array.from(word);
    if (chars.length <= longest) return word;
    const parts = [];
    for (let i = 0; i < chars.length; i += length) {
      parts.push(chars.slice(i, i + length).join(""));
    }
    return parts.join("\u200B");
  });

// An amount stays on one line, lined up on the right
const amountCell = (dollars, style) => ({
  text: formatMoney(dollars),
  alignment: "right",
  noWrap: true,
  ...style,
});

const itemLine = (item) => ({
  columns: [
    {
      width: "*",
      text: [
        breakable(item.name),
        ...(item.sharedWith > 1
          ? [{ text: ` 1/${item.sharedWith}`, noWrap: true }]
          : []),
      ],
    },
    { width: "auto", ...amountCell(item.amount) },
  ],
  columnGap: 6,
  fontSize: 9,
  color: "#555555",
  margin: [8, 2, 0, 0],
});

// How many lines an item's name may take. M, W and non-English characters are
// about twice the width of most.
const lineCount = (name, lineEms) => {
  const wide = (name.match(/[MWmw@%]|[^\x20-\x7e]/g) || []).length;
  const ems = wide + (name.length - wide) * 0.65;
  return Math.ceil(ems / lineEms) || 1;
};

const chunkItems = (items, lineEms) => {
  const chunks = [[]];
  let lines = 0;
  items.forEach((item) => {
    const needed = lineCount(item.name, lineEms);
    if (lines > 0 && lines + needed > MAX_ROW_LINES) {
      chunks.push([]);
      lines = 0;
    }
    chunks[chunks.length - 1].push(item);
    lines += needed;
  });
  return chunks;
};

const nameText = (share) => ({ text: breakable(share.name) });

// By item, one row per person with their amounts beside their name
const itemRows = (share, showItemCosts, withFees) => {
  const amounts = [
    share.subtotal,
    -share.discount,
    share.tax,
    ...(withFees ? [share.fees] : []),
    share.tip,
    share.total,
  ].map((dollars) => amountCell(dollars));
  const lineEms = withFees ? FEE_LINE_EMS : LINE_EMS;
  if (!showItemCosts) return [[nameText(share), ...amounts]];

  if (share.items.length === 0) {
    const none = {
      text: "No items",
      fontSize: 9,
      color: "#555555",
      margin: [8, 2, 0, 0],
    };
    return [[{ stack: [nameText(share), none] }, ...amounts]];
  }

  return chunkItems(share.items, lineEms).map((items, index) => {
    const name = nameText(share);
    if (index > 0) name.text += " (continued)";
    return [
      { stack: [name, ...items.map(itemLine)] },
      ...(index === 0 ? amounts : amounts.map(() => "")),
    ];
  });
};

// The section's content, or nothing for fewer than two people
export const whoOwesWhat = (bill) => {
  const { rowData, people, splitMode, showItemCosts, total } = bill;
  if (people.length < 2) return [];

  const { shares } = summarizeSplit({ rowData, people, bill, splitMode });
  const byItem = splitMode === "item";
  const withFees = byItem && shares.some((share) => share.fees !== 0);
  const headings = byItem
    ? [
        "Items",
        "Discount",
        "Tax",
        ...(withFees ? ["Fees"] : []),
        "Tip",
        "Owes",
      ]
    : ["Total"];
  const lineEms = withFees ? FEE_LINE_EMS : LINE_EMS;
  const blanks = headings.slice(1).map(() => "");

  const rows = byItem
    ? shares.flatMap((share) => itemRows(share, showItemCosts, withFees))
    : shares.map((share) => [nameText(share), amountCell(share.total)]);

  // One enormous name can't fit a page, so then rows have to be able to split
  const oversized =
    byItem &&
    showItemCosts &&
    shares.some((share) =>
      share.items.some(
        (item) => lineCount(item.name, lineEms) > MAX_ROW_LINES
      )
    );

  return [
    {
      table: {
        // The title is a header row so it never ends a page on its own
        headerRows: 2,
        keepWithHeaderRows: 1,
        dontBreakRows: !oversized,
        widths: ["*", ...headings.map(() => "auto")],
        body: [
          [
            {
              text: "Who owes what",
              style: "subheader",
              colSpan: headings.length + 1,
            },
            "",
            ...blanks,
          ],
          [
            { text: "Person", style: "tableHeader" },
            ...headings.map((text) => ({
              text,
              style: "tableHeader",
              alignment: "right",
            })),
          ],
          ...rows,
          [
            { text: "Bill total", bold: true, colSpan: headings.length },
            ...blanks,
            amountCell(total, { bold: true }),
          ],
        ],
      },
      layout: "lightHorizontalLines",
      // Smaller than the rest by item, so that the columns fit. Smaller again
      // for six-figure bills with a Fees column.
      fontSize: byItem ? (withFees && total >= 100000 ? 8.5 : 10) : 12,
      margin: [0, 20, 0, 0],
    },
  ];
};
