// Item name suggestions, from names used before and a list of common dishes.
// Everything stays on the phone. Every function returns new values and changes
// nothing.
//
// A past name is { name, count, lastUsed, rowIds }. rowIds are the rows already
// counted, so saving a bill again counts nothing twice.
import { COMMON_DISHES } from "../config/commonDishes";

const MAX_NAME_LENGTH = 60;
const MAX_PAST_NAMES = 200;
const MAX_OLD_ROW_IDS = 20; // per name, on top of the rows on the bill

// Trim and collapse inner whitespace
const cleanName = (name) =>
  typeof name === "string" ? name.replace(/\s+/g, " ").trim() : "";

const isUsable = (name) =>
  name !== "" && Array.from(name).length <= MAX_NAME_LENGTH;

// For comparing: no case or accents, and an iPhone's curly apostrophe is plain
const fold = (text) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2018\u2019]/g, "'");

// Hyphens, slashes and brackets start a new word too
const spaced = (folded) => folded.replace(/[-/(]+/g, " ");

const prepare = (name) => {
  const key = fold(name);
  return { name, key, words: ` ${spaced(key)}` };
};

const DISHES = COMMON_DISHES.map(prepare);

// Most used first, then most recent
const byUse = (a, b) => b.count - a.count || b.lastUsed - a.lastUsed;

export const suggestNames = (text, pastNames, limit = 3) => {
  // A space at the end is kept: "ice " is a finished word
  const typed = String(text ?? "")
    .replace(/\s+/g, " ")
    .trimStart();
  const query = fold(typed);
  if (!query.trim() || !(limit > 0)) return [];

  const past = [...pastNames].sort(byUse).map(({ name }) => prepare(name));
  const starts = ({ key }) => key.startsWith(query);
  const wordQuery = ` ${spaced(query)}`;
  const hasWord = ({ words }) => words.includes(wordQuery);

  const typedKey = fold(typed.trim()); // not worth offering back
  const used = new Set();
  const found = [];
  const tiers = [
    [past, starts],
    [DISHES, starts],
    [past, hasWord],
    [DISHES, hasWord],
  ];
  for (const [list, matches] of tiers) {
    for (const item of list) {
      if (used.has(item.key) || !matches(item)) continue;
      used.add(item.key);
      if (item.key === typedKey) continue;
      found.push(item.name);
      if (found.length >= limit) return found;
    }
  }
  return found;
};

// Add or count the names on a bill. Safe to call again with the same rows.
//
// How to use it:
// - Call it with all the bill's rows, only after a cell edit is committed
//   (syncRows is the place). Never call it from the open editor's keystrokes:
//   that is what keeps half-typed names out.
// - now is a time in milliseconds, such as Date.now().
// - Save the result with JSON.stringify and read it with parseSavedNames. The
//   storage key has to survive Clear All.
//
// A row renamed later (a typo, or an edit cut short) takes its count with it,
// and a name left with none is forgotten. Deleting a row forgets nothing.
// Rows without a string id are skipped, as they can't be told apart.
export const rememberNames = (pastNames, rows, now) => {
  // What each row on the bill is called now
  const onBill = new Map();
  for (const row of rows) {
    const { id, name } = row ?? {};
    if (typeof id !== "string" || !id) continue;
    const cleaned = cleanName(name);
    onBill.set(
      id,
      isUsable(cleaned) ? { name: cleaned, key: fold(cleaned) } : null
    );
  }

  // Take back the count of any row that no longer has that name
  const byKey = new Map();
  const counted = new Set();
  for (const entry of pastNames) {
    const key = fold(entry.name);
    const rowIds = entry.rowIds.filter(
      (id) => !onBill.has(id) || onBill.get(id)?.key === key
    );
    const count = entry.count - (entry.rowIds.length - rowIds.length);
    if (count < 1) continue;
    rowIds.forEach((id) => counted.add(id));
    byKey.set(key, { ...entry, count, rowIds });
  }

  for (const [id, row] of onBill) {
    if (!row || counted.has(id)) continue;
    const entry = byKey.get(row.key) ?? { count: 0, rowIds: [] };
    byKey.set(row.key, {
      name: row.name, // the latest spelling
      count: entry.count + 1,
      lastUsed: Number(now),
      rowIds: [...entry.rowIds, id],
    });
  }

  return [...byKey]
    .map(([key, entry]) => {
      const here = entry.rowIds.filter((id) => onBill.has(id));
      const old = entry.rowIds.filter((id) => !onBill.has(id));
      // A spelling fix counts when every such row on the bill agrees
      const spellings = new Set(
        [...onBill.values()]
          .filter((row) => row?.key === key)
          .map((row) => row.name)
      );
      return {
        ...entry,
        name: spellings.size === 1 ? [...spellings][0] : entry.name,
        rowIds: [...old.slice(-MAX_OLD_ROW_IDS), ...here],
      };
    })
    .sort(byUse)
    .slice(0, MAX_PAST_NAMES);
};

// Turn the saved string into usable past names, dropping anything broken
export const parseSavedNames = (text) => {
  let saved;
  try {
    saved = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(saved)) return [];

  const keys = new Set();
  return saved
    .reduce((names, entry) => {
      const { name, count, lastUsed, rowIds } = entry ?? {};
      const cleaned = cleanName(name);
      if (!isUsable(cleaned) || keys.has(fold(cleaned))) return names;
      if (!Number.isSafeInteger(count) || count < 1) return names;
      keys.add(fold(cleaned));
      names.push({
        name: cleaned,
        count,
        lastUsed: Number.isFinite(lastUsed) ? lastUsed : 0,
        rowIds: Array.isArray(rowIds)
          ? [...new Set(rowIds.filter((id) => typeof id === "string" && id))]
          : [],
      });
      return names;
    }, [])
    .sort(byUse)
    .slice(0, MAX_PAST_NAMES);
};
