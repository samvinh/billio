// Copied receipt text as bill items. Money is in dollars, null when not found.
// parseReceipt(text) gives { items: [{ name, qty, total }], fees: [{ name,
// amount }], discount, tax, tip, subtotal, total, problems: [] }. Surcharges and
// delivery fees are fees; a service charge or gratuity is in tip.
import { isConfirmed } from "./receiptChecks";
import { tokenize } from "./receiptLines";
import { chooseNames, itemArea, pair } from "./receiptNames";
import { guessTotals, inLabelOrder, solve } from "./receiptSums";

// Every code parseReceipt can report
export const PROBLEMS = [
  "no-items",
  "no-total",
  "prices-unmatched",
  "sums-dont-match",
  "too-long",
];

const MAX_LINES = 600;
const MAX_LINE_LENGTH = 120;
const MAX_LENGTH = MAX_LINES * MAX_LINE_LENGTH;
const MAX_CENTS = 100000000;

const sum = (numbers) => numbers.reduce((total, n) => total + n, 0);
const dollars = (cents) => (cents === null ? null : cents / 100);

const readLines = (text) =>
  String(text ?? "")
    .slice(0, MAX_LENGTH)
    .split(/[\r\n\u2028\u2029]+/)
    .map((line) => line.slice(0, MAX_LINE_LENGTH).replace(/\s+/g, " ").trim())
    .filter(Boolean);

// The amounts that can matter: no zeros from a column of free extras, and
// nothing absurd
const moneyIn = (tokens) => {
  const all = tokens.filter(
    (t) => t.type === "money" && t.cents && Math.abs(t.cents) <= MAX_CENTS
  );
  if (!tokens.some((t) => t.kind === "discount")) return all;
  // "Discount Total" says the coupons over again
  let off = 0;
  let count = 0;
  return all.filter((v) => {
    if (v.cents >= 0) return true;
    if (count > 1 && v.cents === off) return false;
    off += v.cents;
    count += 1;
    return true;
  });
};

// A tip line up among the items that is printed again with the totals. It is a
// tip's share of what comes before it.
const restatedTips = (tokens, values) => {
  const area = itemArea(tokens);
  const boundary = tokens[area.length];
  const restated = new Set();
  if (!boundary || boundary.kind !== "tip") return restated;
  values.forEach((value, i) => {
    const again = values.slice(i + 1).some((v) => v.cents === value.cents);
    const share = value.cents / sum(values.slice(0, i).map((v) => v.cents));
    if (again && value.at > boundary.at && share > 0.12 && share < 0.3) {
      restated.add(value);
    }
  });
  return restated;
};

// A "Gratuity" line above the subtotal isn't one of the totals
const chargeLabels = (labels) =>
  labels
    .slice(labels.findIndex((l) => l.kind === "subtotal") + 1)
    .filter((l) => ["tax", "tip", "fee"].includes(l.kind));

const factsAbout = (tokens, values) => {
  const all = tokens.filter((t) => t.type === "label");
  // "Gratuity" under the total is a suggestion, not a charge
  const end = all.map((l) => l.kind).lastIndexOf("total");
  const labels = end < 0 ? all : all.slice(0, end + 1);
  const area = itemArea(tokens);
  const has = (kind) => labels.some((l) => l.kind === kind);
  return {
    labels,
    discountWord:
      has("discount") || tokens.some((t) => t.type === "name" && t.discount),
    subtotalWord: has("subtotal"),
    totalWord: has("total"),
    // Charges named among the totals
    chargeWords: Math.min(chargeLabels(labels).length, 5),
    restated: restatedTips(tokens, values),
    fits: (items, fix) => {
      const loose = items.filter((v) => !v.owned);
      const count = loose.length - (fix && !loose.length ? 1 : 0);
      if (!count) return true;
      if (chooseNames(area, count).exact) return true;
      return Boolean(fix) && chooseNames(area, count - 1).exact;
    },
  };
};

// Readings to try when the amounts don't add up as copied
const repairs = (values, zeros) => {
  const dollarSigns = values.filter((v) => v.dollar).length;
  // "$3.25" copied as "53.25"
  const noFive = (v) => {
    const digits = String(Math.abs(v.cents));
    return dollarSigns > 1 && !v.dollar && /^5\d{3,}$/.test(digits)
      ? { ...v, cents: Number(digits.slice(1)), dollar: true }
      : v;
  };
  // In a column of free extras, "0.00" copied as "0.01" or "9.00"
  const noSpecks = values.filter((v) => Math.abs(v.cents) >= 25);
  const offZero = noSpecks.filter((v) => !/^[1-9]00$/.test(String(v.cents)));
  return [values.map(noFive), ...(zeros >= 4 ? [noSpecks, offZero] : [])];
};

// Everything comped: the items and coupons cancel, and the totals say 0.00
const allFree = (values, facts, zeros) => {
  const comped =
    zeros >= 2 &&
    facts.totalWord &&
    values.some((v) => v.cents < 0) &&
    sum(values.map((v) => v.cents)) === 0;
  if (!comped) return null;
  const nothing = { cents: 0, at: Infinity };
  return { items: values, subtotal: nothing, total: nothing, charges: [] };
};

const bestReading = (tokens) => {
  const values = moneyIn(tokens);
  const facts = factsAbout(tokens, values);
  const zeros = tokens.filter((t) => t.type === "money" && !t.cents).length;
  const tries = [values, ...repairs(values, zeros)].map((list) => ({
    answer: solve(list, facts)[0],
    values: list,
    facts,
  }));
  const complete = tries.find((t) => t.answer?.subtotal && t.answer.total);
  if (complete) return complete;
  const other = allFree(values, facts, zeros) || inLabelOrder(values, facts);
  if (other) return { answer: other, values, facts };
  const partial = tries.find((t) => t.answer?.total || t.answer?.subtotal);
  if (partial) return partial;
  const guess = guessTotals(values, facts);
  return { answer: guess && { ...guess, guessed: true }, values, facts };
};

// With nothing adding up, take what is labelled
const labelled = (tokens, values) => {
  const after = (kind) => {
    const inline = values.find((v) => v.hint === kind);
    if (inline) return inline;
    return values.find((v) => {
      const label = tokens[v.at - 1];
      return label && label.type === "label" && label.kind === kind;
    });
  };
  const subtotal = after("subtotal");
  const total = after("total");
  const charges = ["tax", "tip"].map(after).filter(Boolean);
  const used = new Set([subtotal, total, ...charges]);
  const stop = tokens[itemArea(tokens).length];
  const items = values.filter(
    (v) =>
      !used.has(v) &&
      !v.hint &&
      (!stop || v.at < stop.at || !(subtotal || total) || v.owned)
  );
  return { items, subtotal, total, charges, fix: null };
};

const FEE_WORDS = /fee|charge|chg|mandate|wage|health|kitchen|delivery|service/i;

// Each charge is tax, tip or a fee, by its own label or else in label order. A
// "0.00" between them takes up its label too.
const sortCharges = (charges, labels, tokens, { subtotal, total }) => {
  const words = chargeLabels(labels);
  const between = (t) =>
    subtotal && total && t.at > subtotal.at && t.at < total.at;
  const zeros = tokens.filter(
    (t) => t.type === "money" && !t.cents && between(t)
  );
  const out = { tax: [], tip: [], fee: [] };
  [...charges, ...zeros]
    .sort((a, b) => a.at - b.at)
    .forEach((charge, i) => {
      const hint = ["tax", "tip", "fee"].includes(charge.hint) && charge.hint;
      const word = words[i];
      const kind = hint || word?.kind || "tax";
      if (!charge.cents) return;
      const name = kind === "fee" && word?.text.replace(/[\s:.=-]+$/, "");
      out[kind].push({ cents: charge.cents, name: name || "Fee" });
    });
  // A line we don't know is only surely a fee when there is a tax line too, and
  // exactly one amount for each label
  const unsure =
    out.fee.some((f) => f.name !== "Fee" && !FEE_WORDS.test(f.name)) &&
    (words.length !== charges.length + zeros.length ||
      !words.some((w) => w.kind === "tax"));
  return { ...out, unsure };
};

// A "2 @ 3.10" line gives its count to the next item that costs that much
const applyUnits = (items, units) => {
  units.forEach((unit) => {
    const fits = (item) => item.cents === unit.qty * unit.cents && !item.counted;
    const item =
      items.find((i) => i.at > unit.at && fits(i)) || items.find(fits);
    if (item) Object.assign(item, { qty: unit.qty, counted: true });
  });
};

// Amounts that come off the bill and belong to no name line: a "Discount" line,
// or a lost minus sign that leaves one price too many
const discountsWithoutNames = (area, prices, fix) => {
  const named = area.some((t) => t.type === "name" && t.discount);
  const aside = prices.filter(
    (p) => !p.owned && (p.hint === "discount" || (p.cents < 0 && !named))
  );
  if (!fix || aside.includes(fix)) return aside;
  const loose = prices.filter((p) => !p.owned && !aside.includes(p)).length;
  const short = chooseNames(area, loose - 1);
  const spare = short.exact && !short.names.some((name) => name.discount);
  return spare ? [...aside, fix] : aside;
};

// Pairs as items, with extras added in and discounts set aside
const buildItems = (pairs, tokens, fix) => {
  const items = [];
  const discounts = [];
  pairs.forEach(([name, price]) => {
    let cents = price ? price.cents : null;
    const isDiscount = cents < 0;
    if (cents !== null && (isDiscount || price === fix)) {
      discounts.push(Math.abs(cents));
      return;
    }
    const parent = items[items.length - 1];
    const extra = name && name.mod === "maybe" && cents !== null;
    if (extra && parent && parent.cents !== null && cents <= parent.cents) {
      parent.cents += cents;
      return;
    }
    items.push({
      name: name ? name.name : "",
      qty: name ? name.qty : 1,
      counted: Boolean(name && name.counted),
      at: (name || price).at,
      fee: Boolean(name && name.fee),
      cents,
    });
  });
  // "& Dip Cup" finishes the name above it
  tokens
    .filter((t) => t.type === "more")
    .forEach((more) => {
      const above = [...items].reverse().find((item) => item.at < more.at);
      if (above) above.name = `${above.name} ${more.text}`;
    });
  return { items, discounts };
};

export const parseReceipt = (text) => {
  const lines = readLines(text);
  const tokens = tokenize(lines.slice(0, MAX_LINES));
  const found = bestReading(tokens);
  const { values, facts } = found;
  const answer = found.answer || { ...labelled(tokens, values), guessed: true };
  const { subtotal, total, charges = [], fix, after } = answer;

  // Item prices: the ones before the totals, and every price on a name's line
  // With items above the subtotal, a priced line under the total isn't one:
  // "Total Savings", or a card payment
  const closed =
    subtotal &&
    total &&
    !answer.guessed &&
    values.some((v) => v.owned && v.at < subtotal.at);
  const prices = values.filter(
    (v) =>
      answer.items.includes(v) ||
      (v.owned && ![total, after].includes(v) && !(closed && v.at > total.at))
  );
  const area = itemArea(tokens);
  const aside = discountsWithoutNames(area, prices, fix);
  const priced = prices.filter((p) => !aside.includes(p));
  const sure = Boolean(subtotal) && !answer.guessed;
  const { pairs, matched } = pair(area, priced, sure);

  const built = buildItems(pairs, tokens, fix);
  applyUnits(
    built.items,
    tokens.filter((t) => t.type === "unit")
  );
  const sorted = sortCharges(charges, facts.labels, tokens, answer);
  // Added up with the items, and listed apart at the end
  sorted.fee.forEach(({ name, cents }) =>
    built.items.push({ name, qty: 1, cents, fee: true })
  );
  const extra = {
    tax: sorted.tax.map((c) => c.cents),
    tip: sorted.tip.map((c) => c.cents),
    fee: sorted.fee.map((c) => c.cents),
  };
  const discounts = [
    ...built.discounts,
    ...aside.map((p) => Math.abs(p.cents)),
    ...(after ? [-after.cents] : []),
  ];

  const money = {
    items: built.items.map((item) => item.cents ?? 0),
    discount: sum(discounts),
    below: after ? -after.cents : 0,
    tax: sum(extra.tax),
    tip: sum(extra.tip),
    fees: sum(extra.fee),
    subtotal: subtotal ? subtotal.cents : null,
    total: total ? total.cents : null,
  };

  const problems = [];
  if (!built.items.length) problems.push("no-items");
  if (money.total === null) problems.push("no-total");
  const unpaired = built.items.some(
    (item) => item.cents === null || !item.name
  );
  if (built.items.length && (!matched || unpaired)) {
    problems.push("prices-unmatched");
  }
  const read = { ...answer, charges, tax: extra.tax };
  const confirmed = isConfirmed(tokens, values, facts, read, money);
  if (built.items.length && (sorted.unsure || !confirmed)) {
    problems.push("sums-dont-match");
  }
  if (lines.length > MAX_LINES || String(text ?? "").length > MAX_LENGTH) {
    problems.push("too-long");
  }

  // A fee with no price, or one taken off, stays in the list to be checked
  const isFee = (item) => item.fee && item.cents > 0;
  const items = built.items.filter((item) => !isFee(item));
  if (!items.length && !problems.includes("no-items")) {
    problems.unshift("no-items");
  }

  return {
    items: items.map(({ name, qty, cents }) => ({
      name,
      qty,
      total: dollars(cents),
    })),
    fees: built.items
      .filter(isFee)
      .map(({ name, cents }) => ({ name, amount: dollars(cents) })),
    discount: discounts.length ? dollars(money.discount) : null,
    tax: extra.tax.length ? dollars(money.tax) : null,
    tip: extra.tip.length ? dollars(money.tip) : null,
    subtotal: dollars(money.subtotal),
    total: dollars(money.total),
    problems,
  };
};
