import { nearestCents } from "./money";

// State for a bill with nothing entered
export const emptyBill = {
  billName: "",
  people: [],
  rowData: [],
  discountPercentage: 0,
  taxPercentage: 0,
  taxType: "percentage", // or 'absolute'
  taxAmount: 0, // dollars, used when absolute
  taxPercentEstimated: false, // the percent is a state average
  tip: 0,
  tipType: "absolute", // or 'percentage'
  fees: 0, // dollars
  splitDivisor: 1,
  splitMode: "even", // or 'item'
};

// Convert a value to a number, using the fallback for empty or invalid values
export const toNumber = (value, fallback = 0) => {
  const number = parseFloat(value);
  return Number.isFinite(number) ? number : fallback;
};

// Parse a number field, keeping it empty while the user is retyping a value
export const parseNumberInput = (value) => toNumber(value, "");

// Some phone number pads only offer a comma for decimals, so "12,5" is 12.5.
// Any other comma that matches thousands is dropped, so "1,200" is still 1200.
export const readCommas = (text, thousands) =>
  /^-?\d*,\d{1,2}$/.test(text)
    ? text.replace(",", ".")
    : text.replace(thousands, "");

// Parse a number typed into the table
export const parseCellNumber = (value) =>
  toNumber(readCommas(String(value ?? "").trim(), /,/g));

let rowIdCount = 0;

// Create an ID that stays unique across page loads
export const createRowId = () => `${Date.now()}-${rowIdCount++}`;

// Give an ID to any saved rows that don't have one yet
export const withRowIds = (rowData) =>
  rowData.map((row) => (row.id ? row : { ...row, id: createRowId() }));

export const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

// Saved text back as a value, or undefined when it can't be read
export const parseJson = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

// Drop a sharedBy that isn't a list of person IDs
const withValidSharedBy = (row) => {
  const { sharedBy, ...rest } = row;
  const isValid =
    Array.isArray(sharedBy) && sharedBy.every((id) => typeof id === "string");
  return sharedBy === undefined || isValid ? row : rest;
};

// Turn the saved rows string into usable rows, dropping anything broken
export const parseSavedRows = (text) => {
  const rows = parseJson(text);
  return Array.isArray(rows)
    ? withRowIds(rows.filter(isPlainObject).map(withValidSharedBy))
    : [];
};

export const getRowData = (api) => {
  const rowData = [];
  api.forEachNode((node) => rowData.push(node.data));
  return rowData;
};

// Trimming to 15 digits drops float error
export const trimFloat = (number) => Number(number.toPrecision(15));

// Round dollars to whole cents, halves away from zero. Trimming first means
// 1.005 is 101 cents and not 100.
const toCents = (dollars) => {
  const cents = Math.round(trimFloat(Math.abs(dollars) * 100));
  return dollars < 0 && cents ? -cents : cents; // never -0
};

// A percentage of a dollar amount, rounded to the cent. Working from whole
// cents keeps half cents exact.
const percentOf = (dollars, percentage) =>
  toCents((toCents(dollars) * percentage) / 10000) / 100;

// Numbers, or numeric strings from older saved rows; anything else is NaN
const rowNumber = (value) =>
  typeof value === "number" || (typeof value === "string" && value.trim())
    ? Number(value)
    : NaN;

// A row's qty * price in whole cents, or null when the row can't be counted
export const lineTotalCents = ({ qty, price }) => {
  const line = rowNumber(qty) * rowNumber(price);
  return Number.isFinite(line) ? toCents(line) : null;
};

export const calculateSubtotal = (rowData) =>
  rowData.reduce((cents, row) => cents + (lineTotalCents(row) ?? 0), 0) / 100;

export const calculateDiscount = (subtotal, discountPercentage) => {
  // 100% or more takes off exactly the subtotal
  if (discountPercentage >= 100) return subtotal;

  return discountPercentage > 0 ? percentOf(subtotal, discountPercentage) : 0;
};

export const calculateTax = (subtotal, discount, taxPercentage) => {
  const taxableAmount = subtotal - discount;
  return percentOf(taxableAmount, taxPercentage);
};

export const calculateTotal = (subtotal, discount, tax, tip, fees = 0) => {
  const cents =
    toCents(subtotal) -
    toCents(discount) +
    toCents(tax) +
    toCents(Number(tip)) +
    toCents(Number(fees));
  return cents / 100;
};

// Split a total into whole cents, grouping people who pay the same amount.
// A negative total mirrors the positive split.
export const calculateSplitShares = (total, splitDivisor) => {
  if (!Number.isInteger(splitDivisor) || splitDivisor < 1) return [];
  if (!Number.isFinite(total)) return [];

  const cents = nearestCents(Math.abs(total));
  const sign = total < 0 ? -1 : 1;
  const base = Math.floor(cents / splitDivisor);
  const extra = cents % splitDivisor; // people who pay one cent more
  const share = (people, amountCents) => ({
    people,
    amount: amountCents ? (sign * amountCents) / 100 : 0, // never -0
  });

  return extra === 0
    ? [share(splitDivisor, base)]
    : [share(extra, base + 1), share(splitDivisor - extra, base)];
};

export const describeShare = ({ people, amount }) =>
  `${people} ${people === 1 ? "pays" : "pay"} $${amount.toFixed(2)}`;

// A share in a list of uneven ones, with the minus sign ahead of the dollar sign
export const describeSignedShare = (share) =>
  describeShare(share).replace("$-", "-$");

export const calculatePercentageTip = (subtotal, tipPercentage) =>
  percentOf(subtotal, tipPercentage);

// A tax percent that can be used
export const isValidRate = (rate) =>
  typeof rate === "number" && rate >= 0 && rate <= 100;

// Dollars that can be used: not negative, and small enough to count in cents
export const isValidAmount = (dollars) =>
  typeof dollars === "number" &&
  dollars >= 0 &&
  Number.isSafeInteger(nearestCents(dollars));

// The whole bill in dollars, each part rounded to the cent
export const calculateBill = (
  rowData,
  {
    discountPercentage,
    taxPercentage,
    taxType,
    taxAmount,
    tip,
    tipType,
    fees,
  } = {}
) => {
  const subtotal = calculateSubtotal(rowData);
  const discount =
    calculateDiscount(subtotal, toNumber(discountPercentage)) || 0;
  const rate = toNumber(taxPercentage);
  const amount = toNumber(taxAmount);
  // Unusable tax entries count as 0
  const tax =
    (taxType === "absolute"
      ? isValidAmount(amount) && toCents(amount) / 100
      : isValidRate(rate) && calculateTax(subtotal, discount, rate)) || 0;
  const tipAmount =
    (tipType === "percentage"
      ? calculatePercentageTip(subtotal, toNumber(tip))
      : toCents(toNumber(tip)) / 100) || 0;
  // Added as they are: no percentage is worked out on them
  const fee = toNumber(fees);
  const feeAmount = isValidAmount(fee) ? toCents(fee) / 100 : 0;
  const total =
    calculateTotal(subtotal, discount, tax, tipAmount, feeAmount) || 0;

  return { subtotal, discount, tax, tip: tipAmount, fees: feeAmount, total };
};
