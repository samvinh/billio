// A bill carried in a link, after "#" so it's never sent to the host. Loaded
// only when needed. Anyone can make a link, so everything in one is checked.
//
// #b=<version><base64url of a checksum and the deflated JSON>z
// The "z" keeps the end a letter, so that apps don't cut the link short.
import { deflateSync, Inflate, strFromU8, strToU8 } from "fflate";
import { createRowId } from "./calculatorUtils";
import { isBlank, readBill } from "./savedBills";
import { isStateCode } from "./tax";

const PREFIX = "#b=";
const VERSION = "1";
const END = "z";
export const MAX_LINK = 6000;
const MAX_UNPACKED = 100000; // bytes
const MAX_ROWS = 200;
const MAX_PEOPLE = 50;
const MAX_TEXT = 300;
const MAX_NUMBER = 1e12;

// FNV-1a, to tell a damaged link
const checksum = (bytes) => {
  let hash = 0x811c9dc5;
  for (const byte of bytes) hash = Math.imul(hash ^ byte, 0x01000193);
  return hash >>> 0;
};

const toBase64 = (bytes) =>
  window
    .btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const fromBase64 = (text) =>
  Uint8Array.from(
    window.atob(text.replace(/-/g, "+").replace(/_/g, "/")),
    (char) => char.charCodeAt(0)
  );

// Stops as soon as there's too much, so a tiny link can't fill the memory
const inflate = (bytes) => {
  const chunks = [];
  let size = 0;
  let done = false;
  const stream = new Inflate((chunk, final) => {
    size += chunk.length;
    if (size > MAX_UNPACKED) throw new Error("too big");
    chunks.push(chunk);
    done = done || final;
  });
  for (let at = 0; at < bytes.length; at += 256) {
    stream.push(bytes.subarray(at, at + 256), at + 256 >= bytes.length);
  }
  if (!done) throw new Error("cut off");
  const all = new Uint8Array(size);
  chunks.reduce((at, chunk) => {
    all.set(chunk, at);
    return at + chunk.length;
  }, 0);
  return all;
};

const check = (ok) => {
  if (!ok) throw new Error("not a bill");
};
const isText = (value, max = MAX_TEXT) =>
  typeof value === "string" && value.length <= max;
const isNumber = (value) =>
  typeof value === "number" && Math.abs(value) <= MAX_NUMBER;
// A row's qty or price: a number, a short string, or nothing
const isAmount = (value) =>
  value === null || isNumber(value) || isText(value, 30);
const isList = (value, max) => Array.isArray(value) && value.length <= max;

// The bill's values that differ from an empty bill, under short keys
const pack = (source, id) => {
  const bill = readBill(source);
  const index = new Map(bill.people.map((person, i) => [person.id, i]));
  const rows = bill.rowData.map(({ qty, name, price, sharedBy }) => {
    const row = [qty ?? null, name ?? null, price ?? null];
    if (sharedBy) {
      row.push(sharedBy.map((p) => index.get(p)).filter((i) => i >= 0));
    }
    return row;
  });
  const values = {
    i: id,
    n: bill.billName || undefined,
    p: bill.people.length ? bill.people.map((p) => p.name) : undefined,
    r: rows.length ? rows : undefined,
    d: bill.discountPercentage || undefined,
    t: bill.taxPercentage || undefined,
    tt: bill.taxType === "absolute" ? 1 : undefined,
    ta: bill.taxAmount || undefined,
    te: bill.taxPercentEstimated ? 1 : undefined,
    ts: bill.taxState || undefined,
    tp: bill.tip || undefined,
    tl: bill.tipType === "percentage" ? 1 : undefined,
    f: bill.fees || undefined,
    s: bill.splitDivisor === 1 ? undefined : bill.splitDivisor,
    m: bill.splitMode === "item" ? 1 : undefined,
  };
  return JSON.stringify(values);
};

// What each key may hold. Any other key is refused.
const FIELDS = {
  i: (v) => typeof v === "string" && /^[\w-]{1,40}$/.test(v),
  n: (v) => isText(v),
  p: (v) => isList(v, MAX_PEOPLE) && v.every((n) => isText(n, 60) && n.trim()),
  r: (v) => isList(v, MAX_ROWS),
  d: isNumber,
  t: isNumber,
  tt: (v) => v === 1,
  ta: isNumber,
  te: (v) => v === 1,
  ts: isStateCode,
  tp: isNumber,
  tl: (v) => v === 1,
  f: isNumber,
  s: isNumber,
  m: (v) => v === 1,
};

const unpack = (values) => {
  check(values && typeof values === "object" && !Array.isArray(values));
  Object.entries(values).forEach(([key, value]) => {
    check(Object.prototype.hasOwnProperty.call(FIELDS, key));
    check(FIELDS[key](value));
  });
  check(values.i);

  const people = (values.p ?? []).map((name) => ({
    id: `p-${createRowId()}`,
    name,
  }));
  const rowData = (values.r ?? []).map((row) => {
    check(isList(row, 4) && row.length >= 3);
    const [qty, name, price, sharedBy] = row;
    check(isAmount(qty) && isAmount(price));
    check(name === null || isText(name));
    if (row.length === 4) {
      check(isList(sharedBy, people.length));
      check(sharedBy.every((i) => Number.isInteger(i) && people[i]));
      check(new Set(sharedBy).size === sharedBy.length);
    }
    return {
      id: createRowId(),
      ...(qty !== null && { qty }),
      ...(name !== null && { name }),
      ...(price !== null && { price }),
      ...(sharedBy && { sharedBy: sharedBy.map((i) => people[i].id) }),
    };
  });
  const bill = readBill({
    billName: values.n,
    people,
    rowData,
    discountPercentage: values.d,
    taxPercentage: values.t,
    taxType: values.tt ? "absolute" : "percentage",
    taxAmount: values.ta,
    taxPercentEstimated: Boolean(values.te),
    taxState: values.ts,
    tip: values.tp,
    tipType: values.tl ? "percentage" : "absolute",
    fees: values.f,
    splitDivisor: values.s,
    splitMode: values.m ? "item" : "even",
  });
  check(!isBlank(bill));
  return { id: values.i, bill };
};

const isBillLink = (hash) => String(hash).startsWith(PREFIX);

// { id, key, bill }, where key is the same for the same contents. null when the
// link is damaged, cut off, too big or from a newer version.
export const readLink = (hash) => {
  try {
    check(isBillLink(hash) && hash.length <= MAX_LINK + 100);
    const text = hash.slice(PREFIX.length);
    check(text[0] === VERSION && text.endsWith(END));
    const data = text.slice(1, -1);
    check(/^[\w-]+$/.test(data));
    const bytes = fromBase64(data);
    const sum = new DataView(bytes.buffer).getUint32(0);
    const packed = bytes.subarray(4);
    check(checksum(packed) === sum);
    const found = unpack(JSON.parse(strFromU8(inflate(packed))));
    return { ...found, key: `${sum.toString(36)}.${data.length}` };
  } catch {
    return null;
  }
};

// The link to a bill from this address, or "" if it can't be carried
export const makeLink = (bill, id, address) => {
  const packed = deflateSync(strToU8(pack(bill, id)), { level: 9 });
  const bytes = new Uint8Array(packed.length + 4);
  new DataView(bytes.buffer).setUint32(0, checksum(packed));
  bytes.set(packed, 4);
  const hash = PREFIX + VERSION + toBase64(bytes) + END;
  const link = address + hash;
  // Never one that wouldn't open
  return link.length <= MAX_LINK && readLink(hash) ? link : "";
};
