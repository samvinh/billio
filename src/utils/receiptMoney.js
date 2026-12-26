// Amounts as they come out of a copied photo. Everything is in whole cents.

// "$4.25", "4. 25", "3,40", "$12:50", "104•20", "(2.00)", "8.00-", "$450"
const AMOUNT = [
  "(\\()?\\s?(-)?\\s?([$£€])?\\s?(-)?\\s?",
  // Six or seven digits only with cents, or item codes would be money
  "(\\d{1,3}(?:,\\d{3})+|\\d{6,7}(?=[.,•·]\\d{2}(?!\\d))|\\d{1,5})",
  "(?:\\s?([.,•·:])\\s?(\\d{1,3}))?",
  "\\s?(?:[€£]\\s?)?(\\))?\\s?(-)?",
].join("");
const WHOLE_LINE = new RegExp(`^[•*]?\\s?${AMOUNT}\\s?[~*A-Z]?$`);
const LINE_END = new RegExp(`^(.*?[^\\d\\s$£€(.,-].*?)[\\s:.]+${AMOUNT}(?:\\s[A-Z*~])?$`);

// A store's tax flag after a price, "2.96 X": Latin letters, look-alikes from
// Greek or Cyrillic, or a zero for "O". Units and "pm" are left alone.
const FLAG =
  /(\d[.,•·]\s?\d{2}\)?-?) (?!(?:lb|oz|kg|ml|ea|am|pm)$)(?:[a-z\u0370-\u03ff\u0400-\u04ff]{1,2}|0)$/i;
const unflag = (line) => line.replace(FLAG, "$1");

// The cents in the matched pieces, or null when they aren't really money
const toAmount = (parts) => {
  const [open, sign1, dollar, sign2, whole, mark, decimals, close, sign3] =
    parts;
  if (mark === ":" && !dollar) return null; // a time
  let digits = whole.replace(/,/g, "");
  let cents;
  if (decimals === undefined) {
    // "$450" lost its decimal point
    if (!dollar || digits.length < 3) return null;
    cents = Number(digits);
  } else {
    if (decimals.length === 3 || (decimals.length === 1 && !dollar)) {
      return null;
    }
    cents = Number(digits) * 100 + Number(decimals.padEnd(2, "0"));
  }
  const negative = Boolean(sign1 || sign2 || sign3 || (open && close));
  return { cents: negative ? -cents : cents, dollar: Boolean(dollar) };
};

// A line that is only an amount
export const readAmount = (line) => {
  const match = unflag(line).match(WHOLE_LINE);
  return match ? toAmount(match.slice(1)) : null;
};

// A line with words and then an amount: { label, cents, dollar }
export const splitPriced = (line) => {
  const match = unflag(line).match(LINE_END);
  if (!match) return null;
  const amount = toAmount(match.slice(2));
  return amount && { label: match[1].trim(), ...amount };
};
