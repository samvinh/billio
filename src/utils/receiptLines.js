// Sorts each line of a receipt: an amount, a totals label, a name, a modifier,
// a "2 @ 3.10" line, or noise.
import { nearestCents } from "./money";
import { readAmount, splitPriced } from "./receiptMoney";

// Fewest letters to add, drop or change to turn a into b
const distance = (a, b) => {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const swap = row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1);
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, swap);
    }
    row = next;
  }
  return row[b.length];
};

const letters = (text) => text.toLowerCase().replace(/[^a-z]/g, "");
const near = (text, word, slack) =>
  Math.abs(text.length - word.length) <= slack && distance(text, word) <= slack;

// "Tip" or "18% Tip", but not "Steak Tips" or "Tip Top Burger"
const TIP =
  /^\W*((add\S*|auto\S*|opt\S*|total|included|\d+(\.\d+)?\s?%)\s*)*tips?\b(?!\s+[a-z]{3})/;

const CATEGORY = /\b(food|alcohol|beverage|liquor|drinks?|wine|beer|bar)\s+total/;

// What a totals label is for, or "" when the line isn't one
const labelKind = (line) => {
  const text = line.toLowerCase();
  const only = letters(line);
  // "VAT 12B 3456" is a number, "Gst 2" is two guests
  if (!only || /#|\d{4}|^gst\s?\d{1,2}$/.test(text)) return "";
  // "1 Balance Bowl" was ordered, whatever its name says
  if (/^\d{1,2}\s?x?\s+[a-z]{2}/.test(text)) return "";
  if (/suggest|tip guide|tip percent|not included/.test(text)) return "other";
  if (/savings/.test(text)) return "other";
  if (/tax\s*invoice/.test(text)) return "";
  if (/discount/.test(text) || near(only, "discount", 2)) return "discount";
  if (/sub[\s.-]*[a-z]ota|\bttl\b|net total/.test(text)) return "subtotal";
  // "Food Total" and "Alcohol Total" are parts of the subtotal
  if (CATEGORY.test(text)) return "subtotal";
  const words = text.split(/[^a-z]+/);
  if (words.some((w) => w.length > 6 && near(w, "subtotal", 1))) {
    return "subtotal";
  }
  if (near(only, "subtotal", 2) || /^s\W*\dtotal/.test(text)) return "subtotal";
  if (only.startsWith("subt") && near(only, "subtotal", 3)) return "subtotal";
  if (/delivery|\bfee\b|surcharge|elivery ch/.test(text)) return "fee";
  if (TIP.test(text) || /gratu|\bgrat\b|service\s*(charge|chg)|svc ch/.test(text)) {
    return "tip";
  }
  if (/\b(tax|gst|hst|pst|qst|vat|iva)\b/.test(text)) return "tax";
  if (/^(sales\s*)?[tf]a[xy]i?\W*$/.test(text)) return "tax";
  if (/\b(cash(less)?|change|visa|mastercard|amex|debit|credit)\b/.test(text)) {
    return "paid";
  }
  if (/tender|payment|\bpaid\b/.test(text)) return "paid";
  if (/\btota[l1i]\b|\bdue\b|^balance(\s*(due|owing))?\W*$/.test(text)) return "total";
  if (near(only, "total", 1) || near(only, "sintetall", 1)) return "total";
  return "";
};

const NOISE = [
  /\d{1,2}[/-]\d{1,2}[/-]\d{2,4}/, // dates
  /\b\d{1,2}[-\s](jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[-\s,.]+\d{2}/i,
  /\b(jan|feb|mar|apr|may|june?|july?|aug|sept?|oct|nov|dec)[a-z]*\.?\s?\d{1,2}\b/i,
  /\d{1,2}\s?:\s?\d{2}/, // times
  /\(?\d{3}\)?[\s.-]\d{3}[\s.-]?\d{3,4}|\d{2}-\d{4}\b/, // phones
  /\b[A-Za-z]{2}[.,]?\s+\d{5}\b|^\d{5}(-\d{4})?$/, // ZIP codes
  /^\d+\s.*\b(st|street|ave|avenue|road|rd|blvd|drive|dr|lane|ln|way|hwy|highway|court|pkwy)\b/i,
  /\b(street|avenue|blvd|highway|boulevard)\b|^[A-Za-z .]+,\s*[A-Z]{2}\.?$/,
  /^\d{3,5}\s+[NSEW]\.?\s|\b(st|rd|ave)\.?$/i,
  /\b(vat|gst|abn)\b.*\d{4}|^gst\s?\d/i,
  /\b(within|next visit|next \d+ days)\b/i,
  /www|https?:|\.com\b|@[a-z]/i,
  // Units, shops and phone numbers in an address
  /^(shop|unit|suite|level)\b.*\d/i,
  /\b[A-Z]{2,3}\s\d{4}$/,
  /^(ph|fax)\b.*\d{4}/i,
  /tax\s*invoice/i,
  // Column headings
  /^((qty|item|description|price|amt|amount)\b[\s.]*)+$/i,
  /^(your\s)?(server|cashier|waiter|clerk|customer)\b/i,
  /^(#\s?of\s)?(table|guests?|check|order|guest check|ticket|reprint|date|time)$/i,
  /\b(thank|welcome|please|come again|survey|feedback|visit|receipt|invoice|signature|me[mn]ber|authori[sz]|approv|validation|redeem|redemption|purchase|offer|printed|promise)/i,
  /\b(dine|dining|eat in|take\s?out|pick\s?up|paid|number|print name|room service)\b/i,
  /\b(restaurant|grazie|factory|welcome)\b|x{4}|\*{4}/i,
  /[!?]|#\s*\d|%|^#|:$/,
];

// "Table 14" and "#Party 3" are headings. "Party Platter" is food.
const HEADING =
  /^(?=.*(\d|#|:)).*\b(table|tbl|guests?|chk|check|order|register|ticket|seat|party|station|terminal|store|tran|seq|reprint|tel|phone|date|time)\b/i;

const isNoise = (line) =>
  letters(line).length < 3 ||
  line.split(/\s+/).length > 8 ||
  NOISE.some((pattern) => pattern.test(line)) ||
  HEADING.test(line.replace(/^\d{1,2}\s?x?\s/i, ""));

// "(2 @8.50)", with the @ often read as 8, 6, 0 or lost
const ANNOTATION =
  /\(\s?(\d{1,2})(?:[.,]?[\s@]|[.,](?=\d{1,2}[.,]\d))[^()]*(\)|$|(?=\s))/;
// The same, with nothing after it: an amount inside isn't the line's price
const ONLY_ANNOTATED = new RegExp(`${ANNOTATION.source}\\s?%?$`);
// A number that is a size, not a count
const SIZE = /^\d+\s?-?(piece|pc|pcs|pk|pack|oz|inch|in|ct|lb|ml|cm)\b|^\d+g\b/i;
const DISCOUNTED =
  /coupon|\bcomp\b|promo|\bpriv\b|\bfree\b|\bre[dc]l?[iu]c|\boff\b/i;
const FREE_FROM = /(gluten|sugar|dairy|nut|fat|lactose|caffeine|alcohol)[\s-]*free/i;
const NEGATIVE_UNIT = /\([^()]*-\s?\d+[.,]\d{2}\)?/;

// A store's item code after the words, maybe with a flag or a stray mark
const STORE_CODE =
  /^(.*[a-z].*?)\s+\d{8,14}(?:\s?[a-z]|\s0|\s?[^\sa-z\d]{1,2})?$/i;

// "012345678901:" is a code with a speck after it, not a "Server:" label
const CODE_SPECK = /(\d{8,14}(?:\s[a-z0])?)\s?[:;.,|'"`’!]+$/i;

// "SODA @ 3.00" ahead of the line's total: the price of one isn't the name
const UNIT_IN_NAME = /^(.*[a-z].*?)\s*[@€]\s?[$£]?\s?\d+[.,]\d{2}$/i;

// The count at the front or in brackets, and the name without it
const readName = (line) => {
  // An item code ahead of the count, as in "A12 4 Gyoza"
  let name = line
    .replace(/^[*«»"'•·>~_|]+\s*/, "")
    .replace(/^[A-Z]{1,2}\d{1,3}\s+(?=\d{1,2}\s+[A-Za-z])/, "");
  let qty = 1;
  let counted = false;
  const note = name.match(ANNOTATION);
  const discount =
    DISCOUNTED.test(name.replace(FREE_FROM, "")) || NEGATIVE_UNIT.test(name);
  if (note) {
    qty = Number(note[1]) || 1;
    name = (
      name.slice(0, note.index) + name.slice(note.index + note[0].length)
    ).trim();
  }
  const front = SIZE.test(name)
    ? null
    : name.match(/^(\d{1,2})(?:\s?[x×]\s+|\s+|(?=[A-Z]\s))(?=\S)/i);
  if (front && Number(front[1]) > 0) {
    qty = Number(front[1]);
    counted = true;
    name = name.slice(front[0].length);
  }
  // "Coke x2"
  const behind = !counted && name.match(/\s[x×]\s?(\d{1,2})$/i);
  if (behind && Number(behind[1]) > 0) {
    qty = Number(behind[1]);
    name = name.slice(0, behind.index);
  }
  return {
    name: name
      .replace(STORE_CODE, "$1")
      .replace(UNIT_IN_NAME, "$1")
      .replace(/[\s.,:;~_-]+$/, "")
      .trim(),
    qty,
    counted,
    annotated: Boolean(note),
    discount,
  };
};

// "no": never has a price. "maybe": may have one, added to the item above.
const modifierKind = (name) => {
  // "$Sauce" is a choice made, not something bought
  if (/^\$\s?[a-z]/i.test(name)) return "no";
  if (/^(no|hold|and|&|w\/o)\b|^&|^\+\s?[$£€]?\d/i.test(name)) return "no";
  if (/^[a-z]{2}/.test(name)) return "no";
  if (/^(add|adu|extra|xtra|sub|substitute|with|w\/|\+)(\b|\s)/i.test(name)) {
    return "maybe";
  }
  if (near(letters(name), "double", 1) && !/\s/.test(name)) return "maybe";
  return "";
};

const UNIT = /^(\d{1,2})\s?[@×x]\s?[$£€]?\s?(\d+[.,]\d{2})$|^(\d{1,2})\s[@086]\s[$£€]?(\d+[.,]\d{2})$/;
const SPLIT_UNIT = /^(\d{1,2})\s?[@0]$/;

// "3,10" or "3.10" in cents
const priceCents = (price) => nearestCents(Number(price.replace(",", ".")));

const unitToken = (qty, price) => ({
  type: "unit",
  qty: Number(qty),
  cents: priceCents(price),
});

const noise = { type: "noise" };

const nameToken = (text) => {
  const read = readName(text);
  const mod = modifierKind(read.name);
  return { type: "name", ...read, mod };
};

// One line as one or two tokens
const readLine = (raw) => {
  const line = raw.replace(CODE_SPECK, "$1");
  const unit = line.match(UNIT);
  if (unit) return [unitToken(unit[1] || unit[3], unit[2] || unit[4])];

  // Stray marks, such as "■." or "----", mean nothing
  if (!/[a-z0-9%]/i.test(line)) return [];

  // A tip table
  if (/%/.test(line) && /=|\(\s?\$|%.*%/.test(line)) return [noise];

  const amount = readAmount(line);
  if (amount) return [{ type: "money", ...amount }];

  // "+ $1.50: Oat milk" describes the line above and is already in its price
  if (/^\+\s?[$£€]?\s?\d/.test(line)) return [];

  const priced = ONLY_ANNOTATED.test(line) ? null : splitPriced(line);
  const label = priced ? priced.label : line;
  const kind = labelKind(label);
  const money = priced && {
    type: "money",
    cents: priced.cents,
    dollar: priced.dollar,
  };
  if (kind) {
    const token = { type: "label", kind, text: label };
    if (!money) return [token];
    return [token, { ...money, hint: kind }];
  }
  if (money) {
    if (letters(label).length < 2) return [noise];
    return [nameToken(label), { ...money, owned: true }];
  }
  if (/^&|^\([A-Za-z][^()]*\)$/.test(line)) return [{ type: "more", text: line }];
  return isNoise(line) && !DISCOUNTED.test(line) && !ANNOTATION.test(line)
    ? [noise]
    : [nameToken(line)];
};

const isNameLine = (line) =>
  /^[A-Z][a-z]/.test(line) &&
  !splitPriced(line) &&
  !labelKind(line) &&
  !isNoise(line);

// "12." on one line and "50" on the next are one amount
const joinBroken = (lines) =>
  lines.reduce((joined, line) => {
    const last = joined[joined.length - 1];
    if (/^\d{2}$/.test(line) && /^\$?\d+[.,]$/.test(last || "")) {
      joined[joined.length - 1] = last + line;
    } else if (/^\d{1,2}$/.test(last || "") && isNameLine(line)) {
      joined[joined.length - 1] = `${last} ${line}`;
    } else {
      joined.push(line);
    }
    return joined;
  }, []);

const SIZE_ONLY =
  /^(\d{1,2}\s?x\s)?((small|medium|large|regular|original|kids?|jumbo)\s?)+$|^\d+\s(piece|pc)s?$/i;

// "Large Regular" then "Cheese Pizza" is one name
const joinSizes = (lines) =>
  lines.reduce((joined, line) => {
    const last = joined[joined.length - 1];
    if (SIZE_ONLY.test(last || "") && /^[A-Z]/.test(line) && !readAmount(line)) {
      joined[joined.length - 1] = `${last} ${line}`;
    } else {
      joined.push(line);
    }
    return joined;
  }, []);

// A fee listed up with the items is added up with them, and listed as a fee
const feesAsItems = (tokens) => {
  const totals = ["subtotal", "tax", "tip", "total"];
  const stop = tokens.findIndex(
    (t) => t.type === "label" && totals.includes(t.kind)
  );
  const listed = (i) =>
    Boolean(tokens[i]) && tokens[i].kind === "fee" && (stop < 0 || i < stop);
  return tokens.map((token, i) => {
    if (listed(i)) return { ...nameToken(token.text), mod: "", fee: true };
    // Its amount stays on its line
    return listed(i - 1) && token.hint === "fee"
      ? { ...token, hint: "", owned: true }
      : token;
  });
};

// A line among the totals that isn't tax or tip, such as "Staff Benefit", is a
// fee
const feeLines = (tokens) => {
  const kinds = tokens.map((t) => (t.type === "label" ? t.kind : ""));
  const last = kinds.lastIndexOf("subtotal");
  const end = kinds.findIndex(
    (kind, i) => i > last && (kind === "total" || kind === "tax")
  );
  const itemsAbove = tokens
    .slice(0, kinds.indexOf("subtotal"))
    .some((t) => t.type === "name");
  if (last < 0 || !itemsAbove) return tokens;
  const final = Math.max(end, kinds.lastIndexOf("total"));
  const isFee = (t, i) =>
    Boolean(t) &&
    t.type === "name" &&
    i > last &&
    i < final &&
    !t.discount &&
    !t.mod &&
    letters(t.name).length > 3;
  return tokens.map((token, i) => {
    if (isFee(token, i)) {
      return { type: "label", kind: "fee", text: token.name };
    }
    return isFee(tokens[i - 1], i - 1) && token.owned
      ? { ...token, owned: false, hint: "fee" }
      : token;
  });
};

// "7 € 3.00", "SODA @ 3.00": an "@", maybe misread, then the price of one
const EACH = /^(?:(\d{1,2})(?:\s+|$))?(.*?)\s*([@€])\s?(\d+[.,]\d{2})$/;
// "8 3.00" under a count: the "@" read as "8"
const EIGHT = /^()()(8)\s(\d+[.,]\d{2})$/;

const centsOn = (line = "") => (readAmount(line) || splitPriced(line))?.cents;

// Unit prices rewritten so they aren't taken for line totals. The proof is that
// count times price is an amount on the receipt.
const readUnits = (lines) => {
  const amounts = new Set(lines.map(centsOn));
  const parse = (line, above) => {
    const counted = /^\d{1,2}$/.test(above || "");
    const match = line.match(EACH) || (counted && line.match(EIGHT));
    if (!match) return null;
    const [, own, name, mark, price] = match;
    const qty = Number(own || (counted && above));
    const each = priceCents(price);
    const proven = qty > 1 && amounts.has(qty * each);
    return { qty, name, mark, price, proven, above: !own };
  };
  const found = lines.map((line, i) => parse(line, lines[i - 1]));
  // One "€" price that isn't a unit price means the receipt is in euros
  const euros = found.some((f) => f && f.mark === "€" && !f.proven);
  const out = [];
  lines.forEach((line, i) => {
    const f = found[i];
    if (!f?.proven || (euros && f.mark === "€")) {
      out.push(line);
      return;
    }
    if (f.above) out.pop();
    out.push(f.name ? `${f.qty} ${f.name}` : `${f.qty} @ ${f.price}`);
  });
  return joinDangling(out);
};

// "5 GREEN", "APPLE @", and further down "4.00" then "20.00"
const joinDangling = (lines) => {
  const out = [...lines];
  for (let i = 1; i < out.length; i++) {
    const head = out[i - 1].match(/^(\d{1,2})\s+[a-z]/i);
    const tail = out[i].match(/^([a-z].*?)\s?@$/i);
    if (!head || !tail || centsOn(out[i - 1]) !== undefined) continue;
    const unit = out.findIndex((line, k) => {
      const one = readAmount(line);
      return one && readAmount(out[k + 1] || "")?.cents === head[1] * one.cents;
    });
    if (unit < 0 || unit === i + 1) continue;
    out.splice(unit, 1);
    out.splice(i - 1, 2, `${out[i - 1]} ${tail[1]}`);
  }
  return out;
};

export const tokenize = (lines) => {
  const tokens = [];
  const clean = readUnits(joinSizes(joinBroken(lines)));
  for (let i = 0; i < clean.length; i++) {
    const split = clean[i].match(SPLIT_UNIT);
    const price = split && readAmount(clean[i + 1] || "");
    // "3 Meatballs @" then the price of one
    const each = !split && /\s@$/.test(clean[i]);
    const one = each && readAmount(clean[i + 1] || "");
    if (one) {
      const name = nameToken(clean[i].replace(/\s@$/, ""));
      // The count is already with the name. The price of one is left out.
      tokens.push(name);
      i++;
    } else if (price) {
      tokens.push(unitToken(split[1], String(price.cents / 100)));
      i++;
    } else if (/^(customer|guest name|name)\s?:$/i.test(clean[i])) {
      tokens.push(noise, noise);
      i++;
    } else {
      tokens.push(...readLine(clean[i]));
    }
  }
  return feeLines(feesAsItems(tokens)).map((token, at) => ({ ...token, at }));
};
