// Works out which amounts are items and which are the totals, by adding up.

const centsIn = (values) => values.reduce((total, v) => total + v.cents, 0);

// Every way to pick up to size entries, smallest picks first
const picks = (list, size) =>
  list.reduce(
    (sets, entry) => [
      ...sets,
      ...sets.filter((s) => s.length < size).map((s) => [...s, entry]),
    ],
    [[]]
  );

const plausible = (charge, base) =>
  charge.cents >= 0 && charge.cents <= Math.abs(base) * 0.45;

// Only the last digit differs. A bigger gap could be a whole missing amount.
const lastDigitOff = (a, b) =>
  a !== b && Math.floor(a / 10) === Math.floor(b / 10);

// The discount that makes the items add up to the subtotal: none, or one
// amount whose minus sign was lost
const discountFor = (items, target, allowed) => {
  const extra = centsIn(items) - target;
  if (extra === 0) return { fix: null };
  if (!allowed || extra < 0 || extra % 2) return null;
  const fix = [...items].reverse().find((v) => v.cents === extra / 2);
  return fix ? { fix } : null;
};

// Totals after a printed subtotal: subtotal - discount + charges = total
const totalsAfter = (values, s, facts) => {
  const base = values[s].cents;
  const rest = values.slice(s + 1, s + 10).filter((v) => v.hint !== "paid");
  const found = [];
  rest.forEach((total) => {
    const gap = total.cents - base;
    const others = rest.filter((v) => v !== total && plausible(v, base));
    if (gap === 0) found.push({ total, charges: [] });
    picks(others.slice(0, 6), 4).forEach((charges) => {
      if (charges.length && centsIn(charges) === gap) {
        found.push({ total, charges });
      }
      // Or a discount listed under the subtotal as well
      const off =
        facts.discountWord &&
        rest.find((v) => v.cents < 0 && centsIn(charges) + v.cents === gap);
      if (off) {
        found.push({ total, charges, after: off });
      }
    });
    // A charge misread by a few cents, when the total is printed more than once
    const repeated = rest.filter((v) => v.cents === total.cents).length > 1;
    const wrong =
      repeated &&
      gap > 0 &&
      facts.chargeWords <= 1 &&
      others.find((v) => v !== total && lastDigitOff(v.cents, gap));
    if (wrong) {
      found.push({ total, charges: [{ ...wrong, cents: gap }], repaired: 1 });
    }
  });
  return found;
};

const score = (answer, values, facts) => {
  const { items, subtotal, total, charges = [], repaired, fix } = answer;
  const used = [subtotal, total, ...charges].filter(Boolean);
  const agreed = used.filter((v) => {
    if (!v.hint) return false;
    if (v === subtotal) return v.hint === "subtotal";
    if (v === total) return v.hint === "total";
    return ["tax", "tip", "fee"].includes(v.hint);
  });
  return (
    (subtotal ? 40 : 0) +
    (total ? 40 : 0) +
    (facts.fits(items, fix) ? 30 : 0) +
    agreed.length * 8 +
    charges.length * 2 -
    // More charges than the receipt names is cash or change adding up by luck
    Math.max(charges.length - facts.chargeWords, 0) * 30 -
    // A named tax or tip with no amount means one was counted as an item
    Math.max(facts.chargeWords - charges.length, 0) * 20 -
    (repaired ? 25 : 0) -
    (fix ? 3 : 0) +
    (total ? values.filter((v) => v.cents === total.cents).length : 0)
  );
};

// The amounts that could be the items above this subtotal
const itemsAbove = (values, i, facts) => {
  const before = values.slice(0, i);
  const lists = [before];
  // "Food Total" and "Alcohol Total" sit between the items and "Sub Total"
  for (let parts = 1; parts <= 3 && before.length > parts; parts++) {
    if (centsIn(before.slice(-parts)) === values[i].cents) {
      lists.push(before.slice(0, -parts));
    }
  }
  return lists.map((list) => list.filter((v) => !facts.restated.has(v)));
};

// Every reading of the amounts that adds up, best first
export const solve = (values, facts) => {
  const answers = [];
  values.forEach((value, i) => {
    // As the printed subtotal
    if (facts.subtotalWord && i > 0 && value.cents > 0 && !value.owned) {
      itemsAbove(values, i, facts).forEach((items) => {
        const match = discountFor(items, value.cents, facts.discountWord);
        if (!match || !items.length) return;
        const totals = totalsAfter(values, i, facts);
        totals.forEach((found) =>
          answers.push({ items, subtotal: value, ...match, ...found })
        );
        if (!totals.length) {
          answers.push({ items, subtotal: value, ...match });
        }
      });
    }
    // As the total, with no subtotal printed
    for (let end = i; end > 0 && i - end <= facts.chargeWords; end--) {
      const items = values.slice(0, end).filter((v) => !facts.restated.has(v));
      const charges = values.slice(end, i);
      const match = discountFor(
        items,
        value.cents - centsIn(charges),
        facts.discountWord
      );
      if (match && items.length && charges.every((c) => plausible(c, value.cents))) {
        answers.push({ items, total: value, charges, ...match });
      }
    }
  });
  return answers
    .map((answer) => ({ ...answer, points: score(answer, values, facts) }))
    .filter((a) => !a.total || a.subtotal || a.total.hint !== "subtotal")
    .sort((a, b) => b.points - a.points);
};

// When the items don't add up: still find "subtotal + charges = total"
export const guessTotals = (values, facts) => {
  const found = [];
  values.forEach((value, i) => {
    // A subtotal comes after items, none of them bigger than it
    if (i === 0 || value.cents <= 0 || value.owned) return;
    if (values.slice(0, i).some((v) => v.cents > value.cents)) return;
    totalsAfter(values, i, facts).forEach((answer) => {
      if (answer.charges.length && answer.charges.every((c) => c.cents >= 0)) {
        const items = values.slice(0, i).filter((v) => !facts.restated.has(v));
        found.push({ items, subtotal: value, fix: null, ...answer });
      }
    });
  });
  const points = (a) => score(a, values, facts);
  return found.sort((a, b) => points(b) - points(a))[0] || null;
};

// The items add up to the subtotal, and the amounts after it follow the labels
// in order. The total is then as printed, even if it doesn't add up.
export const inLabelOrder = (values, facts) => {
  if (!facts.subtotalWord || !facts.totalWord) return null;
  for (let i = 1; i < values.length; i++) {
    const charges = values.slice(i + 1, i + 1 + facts.chargeWords);
    const total = values[i + 1 + facts.chargeWords];
    const fits = (items) =>
      items.length &&
      centsIn(items) === values[i].cents &&
      facts.fits(items, null);
    const items = total && itemsAbove(values, i, facts).find(fits);
    if (items && charges.every((c) => plausible(c, values[i].cents))) {
      return { items, subtotal: values[i], charges, total, fix: null };
    }
  }
  return null;
};
