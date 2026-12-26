import { deflateSync, strToU8 } from "fflate";
import { makeLink, MAX_LINK, readLink } from "./billLink";
import { calculateBill, emptyBill } from "./calculatorUtils";
import { splitMessage } from "./splitMessage";

const SITE = "https://billio.example/";
const hashOf = (link) => link.slice(link.indexOf("#"));
const through = (bill, id = "b-1") =>
  readLink(hashOf(makeLink(bill, id, SITE)));

// A made-up random number generator that repeats
const seeded = (seed) => () =>
  (seed = (seed * 48271) % 2147483647) / 2147483647;

const randomBill = (peopleCount, rowCount, random) => {
  const pick = (list) => list[Math.floor(random() * list.length)];
  const some = (value) => (random() < 0.5 ? value : 0);
  const cents = (max) => Math.floor(random() * max * 100) / 100;
  const people = Array.from({ length: peopleCount }, (_, i) => ({
    id: `p-1766700000000-${i}`,
    name: `${pick(["Ana", "Ben", "Cat", "Dev", "Eli"])} ${i + 1}`,
  }));
  const words = ["Spicy", "Garlic", "Lemon", "Grilled", "Crispy", "House"];
  const foods = ["noodles", "tacos", "salad", "soup", "rice", "wings"];
  return {
    ...emptyBill,
    billName: "Friday dinner",
    people,
    rowData: Array.from({ length: rowCount }, (_, i) => ({
      id: `1766700000000-${i}`,
      qty: pick([1, 1, 1, 2, 3, 0.5, "2", undefined]),
      name: `${pick(words)} ${pick(foods)}`,
      price: pick([cents(40), cents(20), -2.5, "7.25", undefined]),
      ...(people.length &&
        random() < 0.6 && {
          sharedBy: people.filter(() => random() < 0.4).map((p) => p.id),
        }),
    })),
    discountPercentage: some(pick([5, 10, 100, 12.5])),
    taxPercentage: some(8.875),
    taxType: pick(["percentage", "absolute"]),
    taxAmount: some(cents(20)),
    taxState: pick(["", "CA", "NY"]),
    taxPercentEstimated: random() < 0.5,
    tip: some(pick([18, 20, cents(15)])),
    tipType: pick(["percentage", "absolute"]),
    fees: some(cents(9)),
    splitDivisor: pick([1, 2, 3]),
    splitMode: pick(["even", "item"]),
  };
};

test("keeps the total and every share, for random bills", () => {
  const random = seeded(7);
  for (let run = 0; run < 300; run++) {
    const bill = randomBill(
      Math.floor(random() * 6),
      1 + Math.floor(random() * 10),
      random
    );
    const { bill: back, id } = through(bill);
    expect(id).toBe("b-1");
    expect(calculateBill(back.rowData, back)).toEqual(
      calculateBill(bill.rowData, bill)
    );
    expect(splitMessage(back)).toBe(splitMessage(bill));
    expect(back.taxPercentEstimated).toBe(bill.taxPercentEstimated);
    expect(back.taxState).toBe(bill.taxState);
  }
});

test.each([
  [4, 6],
  [4, 20],
  [14, 40],
])("is short for %i people and %i items", (people, rows) => {
  const link = makeLink(
    randomBill(people, rows, seeded(11)),
    "b-1766700000000-0",
    "https://billio.samvinh.com/"
  );
  process.stdout.write(`link ${people}/${rows}: ${link.length}\n`);
  expect(link.length).toBeLessThan(MAX_LINK / 2);
  expect(link).toMatch(/^https:\/\/billio\.samvinh\.com\/#b=1[\w-]+z$/);
});

const lunch = {
  ...emptyBill,
  billName: "Lunch",
  rowData: [{ id: "1", qty: 1, name: "Soup", price: 12 }],
};

test("has a key that changes only with the contents", () => {
  const { key } = through(lunch);
  expect(through(lunch).key).toBe(key);
  expect(through({ ...lunch, tip: 1 }).key).not.toBe(key);
  expect(through(lunch, "b-2").key).not.toBe(key);
});

test("carries only the bill", () => {
  const { bill } = through({
    ...lunch,
    savedTaxRates: { CA: 1 },
    showItemCosts: true,
    fromLink: "x",
  });
  expect(Object.keys(bill).sort()).toEqual(
    [...Object.keys(emptyBill), "taxState"].sort()
  );
});

test("gives no link that is too long or wouldn't open", () => {
  const random = seeded(3);
  const noise = () => random().toString(36).slice(2);
  const rows = Array.from({ length: 200 }, (_, i) => ({
    id: String(i),
    name: noise() + noise() + noise() + noise(),
    price: 1,
  }));
  expect(makeLink({ ...lunch, rowData: rows }, "b-1", SITE)).toBe("");
  const many = Array.from({ length: 201 }, (_, i) => ({ id: String(i) }));
  expect(makeLink({ ...lunch, rowData: many }, "b-1", SITE)).toBe("");
});

// A well-formed link around any contents
const forge = (text, version = "1") => {
  const packed = deflateSync(strToU8(text));
  let sum = 0x811c9dc5;
  for (const byte of packed) sum = Math.imul(sum ^ byte, 0x01000193);
  const bytes = new Uint8Array(packed.length + 4);
  new DataView(bytes.buffer).setUint32(0, sum >>> 0);
  bytes.set(packed, 4);
  const data = window
    .btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `#b=${version}${data}z`;
};
const forged = (values) => readLink(forge(JSON.stringify(values)));
const good = { i: "b-9", n: "Lunch" };

test("refuses damaged, cut off and newer links", () => {
  const hash = hashOf(makeLink(lunch, "b-1", SITE));
  expect(readLink(hash)).toBeTruthy();
  for (let length = 0; length < hash.length; length++) {
    expect(readLink(hash.slice(0, length))).toBeNull();
    // Cut off, with the ending put back
    if (length < hash.length - 1) {
      expect(readLink(hash.slice(0, length) + "z")).toBeNull();
    }
  }
  const at = 20;
  const other = hash[at] === "A" ? "B" : "A";
  expect(readLink(hash.slice(0, at) + other + hash.slice(at + 1))).toBeNull();
  expect(forged(good)).toBeTruthy();
  expect(readLink(forge(JSON.stringify(good), "2"))).toBeNull();
  expect(readLink(forge("not json"))).toBeNull();
  expect(readLink("#b=1!!!!z")).toBeNull();
});

test.each([
  ["a list", [1]],
  ["no ID", { n: "Lunch" }],
  ["an odd ID", { ...good, i: "<b>" }],
  ["an unknown key", { ...good, savedTaxRates: { CA: 1 } }],
  ["a proto key", JSON.parse('{"i":"b","n":"x","__proto__":{"a":1}}')],
  ["a long name", { ...good, n: "x".repeat(301) }],
  ["a number for a name", { ...good, n: 5 }],
  ["too many people", { ...good, p: Array(51).fill("Al") }],
  ["a blank person", { ...good, p: [" "] }],
  ["too many rows", { ...good, r: Array(201).fill([1, "a", 1]) }],
  ["a short row", { ...good, r: [[1]] }],
  ["an object price", { ...good, r: [[1, "a", { x: 1 }]] }],
  ["a huge number", { ...good, tp: 1e300 }],
  ["an unknown person", { ...good, p: ["Al"], r: [[1, "a", 1, [3]]] }],
  ["a sharer twice", { ...good, p: ["Al", "Bo"], r: [[1, "a", 1, [0, 0]]] }],
  ["an unknown state", { ...good, ts: "constructor" }],
  ["a blank bill", { i: "b-9" }],
])("refuses %s", (_, values) => {
  expect(forged(values)).toBeNull();
});

test("stops a tiny link from unpacking to something huge", () => {
  const bomb = forge(JSON.stringify({ ...good, n: "a".repeat(3000000) }));
  expect(bomb.length).toBeLessThan(MAX_LINK);
  expect(readLink(bomb)).toBeNull();
});
