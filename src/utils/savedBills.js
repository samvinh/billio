// Bills kept on the device, as a list under one key. The list functions change
// nothing they are given. Screens should save through updateBills, which reads
// the list again first, so another tab's bills are kept.
import { billTitle } from "./billPdfName";
import { isUntouched } from "./blankRow";
import {
  calculateBill,
  createRowId,
  emptyBill,
  isValidAmount,
  parseSavedRows,
  toNumber,
} from "./calculatorUtils";
import { parsePeople, peopleFromOldBill } from "./people";
import { readItem, writeItem } from "./storage";
import { parseSavedTax } from "./tax";

const KEY = "savedBills";

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isId = (value) => typeof value === "string" && value !== "";

export const newBillId = () => `b-${createRowId()}`;

// The grid can't show two rows with one ID
const withUniqueIds = (rows) => {
  const seen = new Set();
  return rows.map((row) => {
    const usable = isId(row.id) && !seen.has(row.id);
    const id = usable ? row.id : createRowId();
    seen.add(id);
    return usable ? row : { ...row, id };
  });
};

// A bill's own fields, read as strictly as the calculator reads them at load.
// Preferences are left out.
export const readBill = (source) => {
  const read = (key) =>
    source[key] === undefined ? null : String(source[key]);
  const { savedTaxRates, ...tax } = parseSavedTax(read);
  const fees = toNumber(read("fees"));
  const values = {
    ...tax,
    billName: typeof source.billName === "string" ? source.billName : "",
    people: parsePeople(JSON.stringify(source.people ?? [])),
    rowData: withUniqueIds(
      parseSavedRows(JSON.stringify(source.rowData ?? []))
    ),
    discountPercentage: toNumber(read("discountPercentage")),
    tip: toNumber(read("tip")),
    tipType: source.tipType === "percentage" ? "percentage" : "absolute",
    fees: isValidAmount(fees) ? fees : 0,
    splitDivisor: toNumber(read("splitDivisor"), 1),
    splitMode: source.splitMode === "item" ? "item" : "even",
  };
  // Every field of an empty bill, in one order, and the state for its tax
  return Object.fromEntries(
    [...Object.keys(emptyBill), "taxState"].map((key) => [key, values[key]])
  );
};

// Nothing entered. A tax rate alone doesn't count, as one stays after Clear All.
export const isBlank = (bill) => {
  const b = readBill(bill);
  return (
    !b.billName.trim() &&
    b.people.length === 0 &&
    b.rowData.every(isUntouched) &&
    !b.discountPercentage &&
    !b.tip &&
    !b.fees &&
    !(b.taxType === "absolute" && b.taxAmount) &&
    b.splitDivisor <= 1
  );
};

export const sortNewest = (list) =>
  [...list].sort((a, b) => b.updatedAt - a.updatedAt);

// The same text for the same values, whatever order the keys are in
const fingerprint = (value) =>
  JSON.stringify(value, (key, part) =>
    isPlainObject(part)
      ? Object.fromEntries(Object.entries(part).sort())
      : part
  );

// Add or replace. A blank bill changes nothing, so it can't wipe a saved one,
// and an unchanged bill keeps its date. extra is kept beside the bill: fromLink
// and noteClosed, for a copy made from a link.
export const upsertBill = (list, id, bill, now = Date.now(), extra = {}) => {
  if (!isId(id) || isBlank(bill)) return list;
  const next = readBill(bill);
  const old = list.find((entry) => entry.id === id);
  if (old && fingerprint(old.bill) === fingerprint(next)) {
    const same = Object.keys(extra).every((key) => old[key] === extra[key]);
    return same
      ? list
      : list.map((other) => (other === old ? { ...old, ...extra } : other));
  }
  const entry = {
    ...old,
    ...extra,
    id,
    createdAt: old ? old.createdAt : now,
    updatedAt: now,
    bill: next,
  };
  return sortNewest([entry, ...list.filter((other) => other.id !== id)]);
};

export const removeBill = (list, id) => list.filter((entry) => entry.id !== id);

// The bill again as a new one, with new IDs that still match each other
export const duplicateBill = (list, id, now = Date.now(), newId = newBillId()) => {
  const source = list.find((entry) => entry.id === id);
  if (!source) return list;
  const { billName, people, rowData } = source.bill;
  const ids = new Map(
    people.map((person) => [person.id, `p-${createRowId()}`])
  );
  const bill = {
    ...source.bill,
    billName: `${billTitle(billName, people)} copy`,
    people: people.map((person) => ({ ...person, id: ids.get(person.id) })),
    rowData: rowData.map((row) => ({
      ...row,
      id: createRowId(),
      ...(row.sharedBy && {
        sharedBy: row.sharedBy.map((old) => ids.get(old)).filter(Boolean),
      }),
    })),
  };
  return upsertBill(list, newId, bill, now);
};

// What a row of the list shows
export const summary = ({ id, updatedAt, bill }) => ({
  id,
  title: billTitle(bill.billName, bill.people),
  date: new Date(updatedAt),
  total: calculateBill(bill.rowData, bill).total,
  people: bill.people.length,
});

// What's stored: the bills that can be read, and anything else as it was.
// null when the whole value can't be read.
const readStored = () => {
  const text = readItem(KEY);
  if (text === null) return { bills: [], others: [] };
  let saved;
  try {
    saved = JSON.parse(text);
  } catch {
    return null;
  }
  if (!Array.isArray(saved)) return null;

  const bills = [];
  const others = [];
  const ids = new Set();
  saved.forEach((entry) => {
    const { id, createdAt, updatedAt, bill, fromLink, noteClosed } =
      isPlainObject(entry) ? entry : {};
    if (!isId(id) || ids.has(id) || !isPlainObject(bill)) {
      others.push(entry);
      return;
    }
    try {
      const time = (value, other) =>
        Number.isFinite(value) ? value : Number.isFinite(other) ? other : 0;
      bills.push({
        id,
        createdAt: time(createdAt, updatedAt),
        updatedAt: time(updatedAt, createdAt),
        bill: readBill(bill),
        ...(isId(fromLink) && {
          fromLink,
          noteClosed: noteClosed === true,
        }),
      });
      ids.add(id);
    } catch {
      others.push(entry);
    }
  });
  return { bills: sortNewest(bills), others };
};

export const loadBills = () => readStored()?.bills ?? [];

// False when nothing was saved, and then what was there is still there.
// Unreadable entries are written back, and an unreadable value is left alone.
export const saveBills = (list) => {
  const stored = readStored();
  if (!stored) return false;
  const text = JSON.stringify([...list, ...stored.others]);
  writeItem(KEY, text);
  return readItem(KEY) === text;
};

// Read, change and save in one go: { ok, bills }. When ok is false, bills is
// what's still saved.
export const updateBills = (change) => {
  const before = loadBills();
  const after = change(before);
  // Nothing to write, but an unreadable value still means it isn't saved
  const ok = after === before ? readStored() !== null : saveBills(after);
  return { ok, bills: ok ? after : before };
};

// The bill the calculator has been keeping, read the way it reads it
export const readCurrentBill = (read = readItem) => {
  const json = (key) => {
    try {
      return JSON.parse(read(key));
    } catch {
      return [];
    }
  };
  const splitDivisor = toNumber(read("splitDivisor"), 1);
  const saved = Object.fromEntries(
    [...Object.keys(emptyBill), "taxState"].map((key) => [
      key,
      read(key) ?? undefined,
    ])
  );
  return readBill({
    ...saved,
    rowData: json("rowData"),
    people:
      read("people") === null
        ? peopleFromOldBill(read("contributors"), splitDivisor)
        : json("people"),
    // Stored as text
    taxPercentEstimated: read("taxPercentEstimated"),
  });
};

// Once, before there is a list: the current bill becomes the first saved one.
// { ok, id, bills }, where id is null if there was nothing to bring in. The old
// keys are left as they are, so a failure loses nothing and can be retried.
export const importCurrentBill = (now = Date.now()) => {
  if (readItem(KEY) !== null) {
    return { ok: true, id: null, bills: loadBills() };
  }
  const bill = readCurrentBill();
  const id = isBlank(bill) ? null : newBillId();
  const bills = id ? upsertBill([], id, bill, now) : [];
  const ok = saveBills(bills);
  return { ok, id: ok ? id : null, bills: ok ? bills : [] };
};
