// Which lines name the items, and which price belongs to which name.

// A long list of extras takes the misread lines inside it with it
const markExtraLists = (names) => {
  let run = 0;
  let last = -1;
  names.forEach((name, i) => {
    if (!name.mod) return;
    if (last >= 0 && i - last <= 4 && run >= 3) {
      names.slice(last + 1, i).forEach((inside) => {
        if (!inside.annotated && !inside.counted) inside.mod = "no";
      });
      run += i - last;
    } else {
      run = last === i - 1 ? run + 1 : 1;
    }
    last = i;
  });
};

// "1 6 Donut Box" then "6 Glazed Donut" lists what is in the box
const markContents = (names) => {
  names.forEach((name, i) => {
    const parent = names.slice(0, i).reverse().find((n) => n.counted && !n.mod);
    const count = parent && parent.name.match(/^(\d{1,2})\s/);
    if (count && name.counted && name.qty === Number(count[1])) name.mod = "no";
  });
};

// "$Sauce" then "Hot Sauce" spells out the choice
const markChoices = (names) => {
  names.forEach((name, i) => {
    const choice = i > 0 && names[i - 1].name.match(/^\$\s?([a-z]{4,})/i);
    if (choice && name.name.toLowerCase().includes(choice[1].toLowerCase())) {
      name.mod = "no";
    }
  });
};

// The names that could be items, in groups that no other text interrupts
const groupNames = (tokens) => {
  const groups = [[]];
  tokens.forEach((token) => {
    if (token.type === "noise" && groups[groups.length - 1].length) {
      groups.push([]);
    } else if (token.type === "name") {
      groups[groups.length - 1].push(token);
    }
  });
  return groups.filter((group) => group.length);
};

// Names come before the totals, or before the last of several subtotals. A
// receipt that lists totals first has none there, so then every line counts.
export const itemArea = (tokens) => {
  const kinds = tokens.map((t) => (t.type === "label" ? t.kind : ""));
  const after = kinds.findIndex((k) => ["tax", "tip", "total"].includes(k));
  const last = kinds
    .slice(0, after < 0 ? kinds.length : after)
    .lastIndexOf("subtotal");
  const stop = last < 0 ? after : last;
  const before = stop < 0 ? tokens : tokens.slice(0, stop);
  return before.some((t) => t.type === "name") ? before : tokens;
};

const inGroups = (groups) => {
  const counted = (group) => group.filter((n) => n.counted).length;
  const main = groups.reduce(
    (best, g) => (g.length >= best.length ? g : best),
    []
  );
  // Other groups belong too when their lines are numbered like the main ones
  return groups.filter((g) => g === main || (counted(g) && counted(main)));
};

// Ways to choose the item names, most likely first
export const nameChoices = (area) => {
  const all = area.filter((t) => t.type === "name");
  markContents(all);
  markChoices(all);
  markExtraLists(all);
  const main = inGroups(groupNames(area)).flat();
  const firm = main.filter((n) => !n.mod);
  const withExtras = main.filter((n) => n.mod !== "no");
  return [
    firm,
    all.filter((n) => !n.mod && n.counted),
    // An extra that may have a price needs an item above it
    withExtras[0] && !withExtras[0].mod ? withExtras : firm,
    all.filter((n) => !n.mod),
  ];
};

export const chooseNames = (area, count) => {
  const choices = nameChoices(area);
  const exact = choices.slice(0, 3).find((c) => c.length === count);
  const names = exact || choices[0];
  // A likely item had to be dropped to make the count fit
  const dropped = choices[0].some(
    (name) => !name.discount && !names.includes(name)
  );
  return { names, exact: Boolean(exact), dropped };
};

// Name, price, name, price: each price sits right under its own name. A line
// that can't be a name, between two prices, leaves only its own price unnamed.
const alternating = (area, prices) => {
  if (prices.length < 2) return null;
  const byAt = new Map(area.map((t) => [t.at, t]));
  let lost = 0;
  const names = prices.map((price, i) => {
    const above = byAt.get(price.at - 1);
    if (above?.type === "name") return above;
    const higher = byAt.get(price.at - 2);
    const between = i
      ? prices[i - 1].at === price.at - 2
      : higher?.type !== "name";
    if (above?.type !== "noise" || !between) return null;
    lost += 1;
    return undefined;
  });
  // Mostly named, or this isn't that layout
  if (names.includes(null) || lost * 2 >= prices.length) return null;
  const first = names.find(Boolean);
  // Lines before the first pair are the heading. Any other leftover isn't.
  const skipped = area.some(
    (t) => t.type === "name" && !t.mod && t.at > first.at && !names.includes(t)
  );
  return skipped ? null : names;
};

// Pairs in order. Extra names get no price and extra prices get no name.
// Names all come before their prices, or all after. A mixture means one slipped.
const crossed = (pairs) => {
  const sides = pairs
    .filter(([name, price]) => name && price)
    .map(([name, price]) => name.at < price.at);
  return sides.includes(true) && sides.includes(false);
};

// Prices that sit right under a name, yet were paired with another one. One is
// normal where a block of names meets a block of prices.
const askew = (area, pairs) => {
  const byAt = new Map(area.map((t) => [t.at, t]));
  return pairs.filter(([name, price]) => {
    const above = price && byAt.get(price.at - 1);
    return above && above.type === "name" && !above.mod && above !== name;
  }).length;
};

const VENUE = /\b(cafe|café|kitchen|bistro|diner|restaurant|co|inc|llc)\.?$/i;

// The first "item" looks like a heading: it is named like a business, or it
// alone has no count. A real name may have been lost below it.
const headingLike = (area, names) => {
  const [first, ...rest] = names;
  if (!first) return false;
  if (VENUE.test(first.name)) return true;
  const units = area.some((t) => t.type === "unit");
  return !units && !first.counted && rest.length > 1 && rest.every((n) => !n || n.counted);
};

// sure: the prices are all there, as their sum shows
export const pair = (area, prices, sure) => {
  const owned = prices.filter((p) => p.owned);
  const loose = prices.filter((p) => !p.owned);
  const byAt = new Map(area.map((t) => [t.at, t]));
  const ownedPairs = owned.map((price) => [byAt.get(price.at - 1), price]);
  const taken = new Set(ownedPairs.map(([name]) => name));
  const free = area.filter((t) => !taken.has(t));

  let names = [];
  let matched = true;
  if (loose.length) {
    const chosen = chooseNames(free, loose.length);
    const rows = alternating(free, loose);
    // With a line lost, a matching count of names would include a stray one
    const under = rows && (!chosen.exact || rows.includes(undefined)) && rows;
    names = under || chosen.names;
    // With every price there, extra names come from the heading
    if (sure && names.length > loose.length) {
      names = names.slice(-loose.length);
    }
    // A bare line right above the first pair may be the name that was meant
    matched =
      (under || chosen.exact) &&
      !(!under && chosen.dropped) &&
      !(under && free.some((t) => t.type === "name" && t.at === under[0]?.at - 1));
  } else if (owned.length) {
    // Every price is on its name's line, so a bare name between them lost one
    const first = owned[0].at;
    const last = owned[owned.length - 1].at;
    matched = !free.some(
      (t) => t.type === "name" && !t.mod && t.at > first && t.at < last
    );
  } else {
    names = chooseNames(free, 0).names;
    matched = !names.length;
  }
  const loosePairs = Array.from(
    { length: Math.max(names.length, loose.length) },
    (_, i) => [names[i], loose[i]]
  );
  const place = ([name, price]) => (name || price).at;
  return {
    pairs: [...ownedPairs, ...loosePairs].sort((a, b) => place(a) - place(b)),
    matched:
      matched &&
      !crossed(loosePairs) &&
      askew(free, loosePairs) < 2 &&
      !headingLike(free, names),
  };
};
