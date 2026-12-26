// Whether the sums really back up a reading. A doubt here becomes
// "sums-dont-match".

const sum = (numbers) => numbers.reduce((total, n) => total + n, 0);

// Cash taken for the total: a "tax" printed below it is really the change, or
// the real total and the change, both unused by the sums, add up to it
const isCash = (tokens, values, { subtotal, total, charges }) => {
  if (!total || !tokens.some((t) => t.kind === "paid")) return false;
  if (charges.some((charge) => charge.at > total.at)) return true;
  const used = new Set([subtotal, total, ...charges]);
  const spare = values.filter((v) => !used.has(v) && v.cents > 0);
  return spare.some(
    (a) =>
      a.cents > total.cents / 2 &&
      spare.some((b) => a !== b && a.cents + b.cents === total.cents)
  );
};

// A bigger total further down: an amount after ours, then ours plus that amount
const hasBiggerTotal = (tokens, values, { subtotal, total }) => {
  if (!total || (subtotal && subtotal.cents !== total.cents)) return false;
  const tips = tokens.find((t) => t.type === "label" && t.kind === "other");
  const later = values.filter(
    (v) => v.at > total.at && !(tips && v.at > tips.at)
  );
  return later.some(
    (extra, i) =>
      extra.cents > 0 &&
      extra.cents <= total.cents * 0.45 &&
      later.slice(i + 1).some((v) => v.cents === total.cents + extra.cents)
  );
};

// A subtotal or tax is named but its amount never fit, or more was added on
// than the receipt names, as cash and change can by luck
const unclear = (tokens, facts, { subtotal, tax, charges }) => {
  const free = tokens.some((t) => t.type === "money" && !t.cents);
  const taxWord = tokens.some((t) => t.type === "label" && t.kind === "tax");
  return (
    // One amount may have lost its "Tax" label
    charges.length > Math.max(facts.chargeWords, 1) ||
    (!subtotal && charges.length < facts.chargeWords) ||
    (facts.subtotalWord && !subtotal) ||
    (taxWord && !tax.length && !free)
  );
};

const addsUp = (money) => {
  const { items, discount, below, tax, tip, fees, subtotal, total } = money;
  const net = sum(items) - discount;
  if (subtotal !== null) {
    // A printed subtotal may be before or after the discount, with or without
    // a fee or a further discount that is listed under it
    const bases = [net, net + below, sum(items), net - fees, sum(items) - fees];
    if (!bases.includes(subtotal)) return false;
  }
  return total === null || net + tax + tip === total;
};

// read is the chosen amounts and the tax among them. money is what will be
// returned, in cents.
export const isConfirmed = (tokens, values, facts, read, money) => {
  const steep = money.subtotal && money.tax > money.subtotal * 0.25;
  return (
    !steep &&
    !hasBiggerTotal(tokens, values, read) &&
    !isCash(tokens, values, read) &&
    !unclear(tokens, facts, read) &&
    addsUp(money)
  );
};
