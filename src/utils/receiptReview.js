// A read receipt while it is checked, and how it goes onto the bill. All the
// sums are in whole cents.
import { calculateBill, calculateDiscount, toNumber } from "./calculatorUtils";
import { isUntouched } from "./blankRow";

const MAX_CENTS = 100000000; // $1,000,000
const MAX_QTY = 999;

const toCents = (dollars) => Math.round(dollars * 100);
const sum = (values) => values.reduce((total, value) => total + value, 0);
const asText = (cents) => (cents / 100).toFixed(2);

// Whatever the reader found, as whole cents, or null
const foundCents = (value) =>
  typeof value === "number" && Math.abs(toCents(value)) <= MAX_CENTS
    ? toCents(value)
    : null;

// Boxes hold text, so anything can be typed while editing
export const draftLine = (key, { name = "", qty = 1, total = null } = {}) => ({
  key,
  name: String(name ?? "").trim(),
  qty: String(Number.isInteger(qty) && qty >= 1 && qty <= MAX_QTY ? qty : 1),
  total: foundCents(total) === null ? "" : asText(foundCents(total)),
});

// A receipt's total or subtotal below zero is a misreading, so it's left out
const sumCents = (value) => {
  const cents = foundCents(value);
  return cents !== null && cents >= 0 ? cents : null;
};

export const createDraft = (receipt) => {
  // Zero tax is worth keeping, but no tip or discount is just none
  const box = (value, least) => {
    const cents = foundCents(value);
    return cents !== null && cents >= least ? asText(cents) : null;
  };
  const fees = (receipt?.fees || []).filter((fee) => sumCents(fee?.amount) > 0);
  const feeCents = sum(fees.map((fee) => sumCents(fee.amount)));
  return {
    items: (receipt?.items || []).map((item, i) => draftLine(i, item || {})),
    fees: feeCents ? asText(feeCents) : null,
    // "Fee" is what the reader calls one that had no name
    feeNames: fees
      .map((fee) => String(fee.name ?? "").trim())
      .filter((name) => name && name !== "Fee"),
    discount: box(receipt?.discount, 1),
    tax: box(receipt?.tax, 0),
    tip: box(receipt?.tip, 1),
    subtotal: sumCents(receipt?.subtotal),
    total: sumCents(receipt?.total),
    // With no items there is no review to show them on
    problems: (receipt?.problems || []).filter((code) => code !== "no-items"),
  };
};

// Typed dollars as cents: null when empty, NaN when it isn't an amount
export const readMoney = (text) => {
  let value = String(text ?? "").replace(/[$\s]/g, "");
  if (!value) return null;
  // Some number pads only offer a comma
  value = /^-?\d*,\d{1,2}$/.test(value)
    ? value.replace(",", ".")
    : value.replace(/,(?=\d{3})/g, "");
  if (!/^-?(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(value)) return NaN;
  const cents = toCents(Number(value));
  return Math.abs(cents) <= MAX_CENTS ? cents || 0 : NaN;
};

const readQty = (text) => {
  const value = String(text).trim();
  if (!value) return 1;
  const qty = /^\d+$/.test(value) ? Number(value) : NaN;
  return qty >= 1 && qty <= MAX_QTY ? qty : NaN;
};

// An added line that was never filled in
const isEmptyLine = ({ name, qty, total }) =>
  !name.trim() && !total.trim() && ["", "1"].includes(qty.trim());

// The boxes as numbers. A box that can't be read is listed in errors.
export const readDraft = (draft) => {
  const errors = {};
  const filled = draft.items.filter((item) => !isEmptyLine(item));
  // Lines that still look unfinished, by key
  const noPrice = filled
    .filter((item) => readMoney(item.total) === null)
    .map((item) => item.key);
  const noName = filled
    .filter((item) => !item.name.trim())
    .map((item) => item.key);
  const lines = filled.map((item) => {
    const qty = readQty(item.qty);
    const cents = readMoney(item.total) ?? 0;
    if (Number.isNaN(qty)) errors[`${item.key}.qty`] = true;
    if (Number.isNaN(cents)) errors[`${item.key}.total`] = true;
    return { name: item.name.trim(), qty: qty || 1, cents: cents || 0 };
  });

  const extra = (name) => {
    const cents = draft[name] === null ? null : readMoney(draft[name]);
    if (cents !== null && !(cents >= 0)) {
      errors[name] = true;
      return null;
    }
    return cents;
  };
  const tax = extra("tax");
  const tip = extra("tip");
  const discount = extra("discount");
  const fees = extra("fees");

  const sumCents =
    sum(lines.map((line) => line.cents)) +
    (tax || 0) +
    (tip || 0) +
    (fees || 0) -
    (discount || 0);

  return {
    lines,
    noPrice,
    noName,
    tax,
    tip: tip || null,
    discount: discount || null,
    fees: fees || null,
    sumCents,
    errors,
    isValid: Object.keys(errors).length === 0,
  };
};

// Billio's price is for one. A line that doesn't divide evenly goes in whole,
// so the money stays exact.
export const toRow = ({ name, qty, cents }) => {
  if (cents % qty === 0) return { qty, name, price: cents / qty / 100 };
  return { qty: 1, name: `${qty} × ${name || "Item"}`, price: cents / 100 };
};

// The percent, to the hundredth, that takes off exactly this much, or null
export const discountPercent = (subtotalCents, discountCents) => {
  if (subtotalCents <= 0 || discountCents > subtotalCents) return null;
  const nearest = Math.round((discountCents * 10000) / subtotalCents);
  const match = [nearest, nearest - 1, nearest + 1].find(
    (hundredths) =>
      hundredths > 0 &&
      hundredths <= 10000 &&
      toCents(calculateDiscount(subtotalCents / 100, hundredths / 100)) ===
        discountCents
  );
  return match === undefined ? null : match / 100;
};

// What the bill already has that a receipt could replace
export const billHas = ({
  taxType,
  taxAmount,
  taxPercentage,
  tip,
  discountPercentage,
  fees,
}) => ({
  tax: toNumber(taxType === "absolute" ? taxAmount : taxPercentage) > 0,
  tip: toNumber(tip) > 0,
  discount: toNumber(discountPercentage) > 0,
  fees: toNumber(fees) > 0,
});

// The rows to add, the settings to change, and the bill that results. keep says
// which of the bill's own tax, fees, tip and discount stay.
export const planReceipt = (values, rows, bill, keep = {}) => {
  const has = billHas(bill);
  const uses = (name) => values[name] != null && !(keep[name] && has[name]);
  const added = values.lines.map(toRow);
  const settings = {};
  let discountLine = false;

  if (uses("tax")) {
    Object.assign(settings, {
      taxType: "absolute",
      taxAmount: values.tax / 100,
    });
  }
  if (uses("tip")) {
    Object.assign(settings, { tipType: "absolute", tip: values.tip / 100 });
  }
  if (uses("fees")) settings.fees = values.fees / 100;
  if (uses("discount")) {
    // A percent would also come off items that were there before
    const percent = rows.every(isUntouched)
      ? discountPercent(
          sum(values.lines.map((line) => line.cents)),
          values.discount
        )
      : null;
    settings.discountPercentage = percent ?? 0;
    if (percent === null) {
      discountLine = true;
      added.push({ qty: 1, name: "Discount", price: -values.discount / 100 });
    }
  }

  return {
    rows: added,
    settings,
    discountLine,
    after: calculateBill([...rows, ...added], { ...bill, ...settings }),
  };
};
