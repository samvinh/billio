// Split a bill by who had which item. All the maths is in whole cents, and
// BigInt is used where a product or fraction could lose precision.
/* global BigInt */
import { lineTotalCents } from "./calculatorUtils";

const toDollars = (cents) => (cents || 0) / 100; // never -0
const billCents = (dollars) => Math.round(dollars * 100);
const sum = (values) => values.reduce((total, value) => total + value, 0);

// Larger BigInt first, then people order
const largestFirst = (values) => (a, b) => {
  if (values[a] === values[b]) return a - b;
  return values[a] > values[b] ? -1 : 1;
};

// The smallest number every count from 1 to max divides into
const commonMultiple = (max) => {
  let multiple = BigInt(1);
  for (let count = 2; count <= max; count++) {
    let [a, b] = [multiple, BigInt(count)];
    while (b) [a, b] = [b, a % b];
    multiple = (multiple / a) * BigInt(count);
  }
  return multiple;
};

// Largest-remainder allocation. A negative amount mirrors the positive one.
const allocate = (cents, weights) => {
  const amount = BigInt(Math.abs(cents));
  const sign = cents < 0 ? -1 : 1;
  const parts = weights.map(BigInt);
  const whole = parts.reduce((total, part) => total + part, BigInt(0));
  const shares = parts.map((part) => Number((amount * part) / whole));
  const remainders = parts.map((part) => (amount * part) % whole);

  let left = Math.abs(cents) - sum(shares);
  [...shares.keys()].sort(largestFirst(remainders)).forEach((index) => {
    if (left > 0) {
      shares[index]++;
      left--;
    }
  });

  return shares.map((share) => sign * share);
};

export const splitByItem = ({ rowData, people, bill }) => {
  if (people.length === 0) return [];

  // What each person is owed (exact share minus paid), in cents * scale
  const scale = commonMultiple(people.length);
  const owed = people.map(() => BigInt(0));
  const items = people.map(() => []);
  const subtotals = people.map(() => 0);
  const everyone = [...people.keys()];

  rowData.forEach((row) => {
    const line = lineTotalCents(row);
    if (line === null) return;

    const ids = new Set(Array.isArray(row.sharedBy) ? row.sharedBy : []);
    const listed = everyone.filter((index) => ids.has(people[index].id));
    const sharers = listed.length ? listed : everyone;

    const base = Math.floor(line / sharers.length);
    const extra = line - base * sharers.length; // people who pay a cent more
    const exact = (BigInt(line) * scale) / BigInt(sharers.length);

    [...sharers].sort(largestFirst(owed)).forEach((index, rank) => {
      const cents = rank < extra ? base + 1 : base;
      owed[index] += exact - BigInt(cents) * scale;
      subtotals[index] += cents;
      items[index].push({
        rowId: row.id,
        name: row.name ?? "",
        sharedWith: sharers.length,
        amount: toDollars(cents),
      });
    });
  });

  // Coupons can push a subtotal below zero, which counts as no weight
  let weights = subtotals.map((cents) => Math.max(cents, 0));
  if (sum(weights) === 0) weights = people.map(() => 1);

  const discounts = allocate(billCents(bill.discount), weights);
  const taxes = allocate(billCents(bill.tax), weights);
  const tips = allocate(billCents(bill.tip), weights);
  const fees = allocate(billCents(bill.fees || 0), weights);

  return people.map(({ id, name }, index) => ({
    id,
    name,
    items: items[index],
    subtotal: toDollars(subtotals[index]),
    discount: toDollars(discounts[index]),
    tax: toDollars(taxes[index]),
    tip: toDollars(tips[index]),
    fees: toDollars(fees[index]),
    total: toDollars(
      subtotals[index] -
        discounts[index] +
        taxes[index] +
        tips[index] +
        fees[index]
    ),
  }));
};
