// Pieces of text found on a photo, put back into the receipt's printed rows.
// A piece is { text, cx, cy, w, h, angle }.

const median = (numbers) => {
  const sorted = [...numbers].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
};

// How far the page is turned, told by the long pieces
export const pageTilt = (pieces) => {
  const long = pieces.filter((p) => p.w > p.h * 3);
  return median((long.length ? long : pieces).map((p) => p.angle));
};

// The pieces as they would sit on a level page
const straighten = (pieces) => {
  const tilt = pageTilt(pieces);
  const cos = Math.cos(tilt);
  const sin = Math.sin(tilt);
  return pieces.map((p) => {
    const x = p.cx * cos + p.cy * sin;
    const y = p.cy * cos - p.cx * sin;
    return { ...p, x, y, left: x - p.w / 2, right: x + p.w / 2 };
  });
};

// Taken left to right, a piece joins the row whose last piece it is level with.
// Following the neighbor, not the whole row, keeps up with curled paper.
export const groupRows = (pieces) => {
  const rows = [];
  straighten(pieces)
    .sort((a, b) => a.left - b.left)
    .forEach((piece) => {
      let best = null;
      let nearest = 0.55;
      rows.forEach((row) => {
        const last = row[row.length - 1];
        const height = Math.min(piece.h, last.h);
        const off = Math.abs(piece.y - last.y) / height;
        const over = last.right - piece.left > height;
        if (!over && off < nearest) {
          best = row;
          nearest = off;
        }
      });
      if (best) best.push(piece);
      else rows.push([piece]);
    });
  const middle = (row) => row.reduce((sum, p) => sum + p.y, 0) / row.length;
  return rows.sort((a, b) => middle(a) - middle(b));
};

const PRICED = /\d[.,]\d{2}(?!\d)/;

// An extra with no price, set in from the item it goes with. Pasted text loses
// the indent; here it shows that no price is missing.
const dropExtras = (rows) => {
  const priced = rows.map((row) => PRICED.test(row.text));
  const last = priced.lastIndexOf(true);
  let above = null;
  return rows.filter((row, i) => {
    if (priced[i]) {
      above = row;
      return true;
    }
    return !above || i > last || row.left - above.left < row.h * 0.6;
  });
};

// Slips the reader makes on receipt print
const tidy = (lines) => {
  // Stores print a letter after each price, and its "O" reads as a zero
  const flagged = lines.some((line) => /\.\d{2} [FNOTX]$/.test(line));
  return lines.map((line) => {
    const text = line
      .replace(/(tot) (al)\b/gi, "$1$2")
      .replace(/^ta[x×]?\.?(?= \$?\d+\.\d{2}$)/i, "Tax")
      .replace(/([A-Z])0(?=[A-Z])/g, "$1O");
    return flagged ? text.replace(/(\.\d{2})0$/, "$1 0") : text;
  });
};

// The receipt's text, one printed row to a line
export const rowText = (pieces) => {
  const rows = groupRows(pieces.filter((p) => p.text)).map((row) => ({
    text: row.map((p) => p.text).join(" "),
    left: row[0].left,
    h: median(row.map((p) => p.h)),
  }));
  return tidy(dropExtras(rows).map((row) => row.text)).join("\n");
};
