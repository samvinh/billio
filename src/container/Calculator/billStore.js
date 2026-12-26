// How the calculator keeps the open bill: in its own keys, as it always has, and
// as one entry of the saved bills
import {
  importCurrentBill,
  isBlank,
  loadBills,
  newBillId,
  readCurrentBill,
  removeBill,
  updateBills,
  upsertBill,
} from "../../utils/savedBills";
import { joinNames } from "../../utils/people";
import { readItem, writeItem } from "../../utils/storage";
import { parseSavedTax } from "../../utils/tax";

// A short mark of what the keys hold, to tell if something else wrote them
const stamp = (bill) => {
  let hash = 0;
  for (const char of JSON.stringify(bill)) {
    hash = (Math.imul(hash, 31) + char.codePointAt(0)) | 0;
  }
  return String(hash);
};

// Save the bill under its ID. False when the list couldn't be saved.
export const persist = (id, state) => {
  const copy = [
    ["billName", state.billName],
    ["rowData", JSON.stringify(state.rowData)],
    ["people", JSON.stringify(state.people)],
    // Older versions of the app read this
    ["contributors", joinNames(state.people)],
    ["tipType", state.tipType],
    ["discountPercentage", state.discountPercentage],
    ["taxPercentage", state.taxPercentage],
    ["taxType", state.taxType],
    ["taxAmount", state.taxAmount],
    ["taxState", state.taxState],
    ["savedTaxRates", JSON.stringify(state.savedTaxRates)],
    ["taxPercentEstimated", state.taxPercentEstimated],
    ["tip", state.tip],
    ["fees", state.fees],
    ["splitDivisor", state.splitDivisor],
    ["splitMode", state.splitMode],
    ["showItemCosts", state.showItemCosts],
  ];
  copy.forEach(([key, value]) => writeItem(key, value));
  const copied = copy.every(([key, value]) => readItem(key) === String(value));
  // "" says the keys were only partly written
  writeItem("copyStamp", copied ? stamp(readCurrentBill()) : "");
  writeItem("currentBillId", id);

  const { fromLink, noteClosed } = state;
  const extra = fromLink ? { fromLink, noteClosed: Boolean(noteClosed) } : {};
  const { ok } = updateBills((list) => {
    if (!isBlank(state)) {
      return upsertBill(list, id, state, Date.now(), extra);
    }
    // Emptied, so it isn't kept
    return list.some((entry) => entry.id === id) ? removeBill(list, id) : list;
  });
  return ok;
};

// A saved bill as the calculator shows it
export const asShown = (entry) => ({
  ...entry?.bill,
  fromLink: entry?.fromLink || "",
  noteClosed: Boolean(entry?.noteClosed),
});

// The bill that was open: { id, bill, ok }. The first time, the bill from before
// there was a list becomes the first one in it.
export const loadOpenBill = () => {
  const first = importCurrentBill();
  const bills = loadBills();
  let id = first.id || readItem("currentBillId");
  const entry = bills.find((other) => other.id === id);
  const copy = readCurrentBill();
  const mark = readItem("copyStamp");
  let bill = copy;

  // The keys have the latest edits, even ones the list had no room for. But a
  // part-written or emptied copy never replaces a saved bill.
  if (entry && (mark === "" || isBlank(copy))) {
    bill = entry.bill;
  } else {
    // Written by something else, such as an older version still open: it may be
    // another bill, so it mustn't overwrite this one
    const foreign = mark !== null && mark !== stamp(copy);
    if ((!entry || foreign) && !isBlank(copy)) {
      // Never a second entry for a bill that's already there
      const same = JSON.stringify(copy);
      const found = bills.find((o) => JSON.stringify(o.bill) === same);
      id = found?.id || (foreign ? newBillId() : id);
    }
  }
  id = id || newBillId();
  writeItem("currentBillId", id);

  const { savedTaxRates } = parseSavedTax(readItem);
  const showItemCosts = readItem("showItemCosts") === "true";
  const { fromLink, noteClosed } = asShown(bills.find((o) => o.id === id));
  return {
    id,
    bill: { ...bill, savedTaxRates, showItemCosts, fromLink, noteClosed },
    ok: first.ok,
  };
};
