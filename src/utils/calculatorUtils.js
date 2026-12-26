// src/utils/calculatorUtils.js

// State for a bill with nothing entered
export const emptyBill = {
  billName: "",
  contributors: "",
  rowData: [],
  subtotal: 0,
  discountPercentage: 0,
  discount: 0,
  taxPercentage: 0,
  tax: 0,
  tip: 0,
  tipType: "absolute", // or 'percentage'
  total: 0,
  splitDivisor: 1,
};

// Convert a value to a number, using the fallback for empty or invalid values
export const toNumber = (value, fallback = 0) => {
  const number = parseFloat(value);
  return Number.isFinite(number) ? number : fallback;
};

// Parse a number field, keeping it empty while the user is retyping a value
export const parseNumberInput = (value) => toNumber(value, "");

// Parse a number typed into the table. Some phone number pads only offer a
// comma for decimals, so "12,5" is 12.5, while "1,200" is still 1200.
export const parseCellNumber = (value) => {
  const text = String(value ?? "").trim();
  const normalized = /^-?\d*,\d{1,2}$/.test(text)
    ? text.replace(",", ".")
    : text.replace(/,/g, "");
  return toNumber(normalized);
};

let rowIdCount = 0;

// Create an ID that stays unique across page loads
export const createRowId = () => `${Date.now()}-${rowIdCount++}`;

// Give an ID to any saved rows that don't have one yet
export const withRowIds = (rowData) =>
  rowData.map((row) => (row.id ? row : { ...row, id: createRowId() }));

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

// Turn the saved rows string into usable rows, dropping anything broken
export const parseSavedRows = (text) => {
  let rows;
  try {
    rows = JSON.parse(text);
  } catch {
    return [];
  }
  return Array.isArray(rows) ? withRowIds(rows.filter(isPlainObject)) : [];
};

export const getRowData = (api) => {
  const rowData = [];
  api.forEachNode((node) => rowData.push(node.data));
  return rowData;
};

export const calculateSubtotal = (rowData) => {
  return rowData.reduce(
    (sum, { qty, price }) => (qty && price ? sum + qty * price : sum),
    0
  );
};

export const calculateDiscount = (subtotal, discountPercentage) => {
  // 100% or more takes off exactly the subtotal
  if (discountPercentage >= 100) return subtotal;

  return discountPercentage > 0
    ? Math.round(subtotal * (discountPercentage / 100) * 100) / 100
    : 0;
};

export const calculateTax = (subtotal, discount, taxPercentage) => {
  const taxableAmount = subtotal - discount;
  return Math.round(taxableAmount * (taxPercentage / 100) * 100) / 100;
};

export const calculateTotal = (subtotal, discount, tax, tip) => {
  return Math.round((subtotal - discount + tax + Number(tip)) * 100) / 100;
};

// Split a total into whole cents, grouping people who pay the same amount.
// A negative total mirrors the positive split.
export const calculateSplitShares = (total, splitDivisor) => {
  if (!Number.isInteger(splitDivisor) || splitDivisor < 1) return [];
  if (!Number.isFinite(total)) return [];

  const cents = Math.round(Math.abs(total) * 100);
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

export const calculatePercentageTip = (subtotal, tipPercentage) => {
  // subtotal * percentage is the tip in cents
  return Math.round(subtotal * tipPercentage) / 100;
};
