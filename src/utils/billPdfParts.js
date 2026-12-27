// What the parts of the exported PDF share
import { formatMoney, nearestCents } from "./money";

export const TEAL = "#0b6b5f";
export const GRAY = "#54635d";
export const LINE = "#dde5e2";

export const isZero = (dollars) => nearestCents(dollars) === 0;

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
export const amountCell = (dollars, style) => ({
  text: formatMoney(dollars),
  alignment: "right",
  noWrap: true,
  ...style,
});

// A label on the left and, when there is one, its amount on the right
export const amountLine = (label, amount, style) => ({
  columns: [
    { width: "*", text: label },
    ...(amount === undefined ? [] : [{ width: "auto", ...amountCell(amount) }]),
  ],
  columnGap: 12,
  ...style,
});

// Thin lines between rows, and none around them. The heading is a header row,
// so it never ends a page on its own.
export const section = (heading, rows, { keepRows = true, pad = 7 } = {}) => {
  const columns = rows[0].length;
  return {
    table: {
      headerRows: 1,
      keepWithHeaderRows: 1,
      dontBreakRows: keepRows,
      widths: columns === 1 ? ["*"] : ["*", "auto"],
      body: [
        columns === 1
          ? [{ text: heading, style: "heading" }]
          : [{ text: heading, style: "heading", colSpan: 2 }, ""],
        ...rows,
      ],
    },
    layout: {
      hLineWidth: (i, node) => (i > 1 && i < node.table.body.length ? 0.75 : 0),
      vLineWidth: () => 0,
      hLineColor: () => LINE,
      paddingLeft: (i) => (i ? 12 : 0),
      paddingRight: () => 0,
      paddingTop: () => pad,
      paddingBottom: () => pad,
    },
    margin: [0, 0, 0, 18],
  };
};

// How many lines a name may take. M, W and non-English characters are about
// twice the width of most. Errs on the high side.
export const lineCount = (name, lineEms) => {
  const wide = (name.match(/[MWmw@%]|[^\x20-\x7e]/g) || []).length;
  const ems = wide + (name.length - wide) * 0.65;
  return Math.ceil(ems / lineEms) || 1;
};
