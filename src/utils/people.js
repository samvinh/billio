// The people on a bill. Every function returns new values and changes nothing.
import { createRowId } from "./calculatorUtils";

const MAX_NAME_LENGTH = 30;
const MAX_PLACEHOLDER_PEOPLE = 20;

// Trim, collapse inner whitespace and cap the length, without cutting an emoji
const cleanName = (name) => {
  const text = String(name ?? "")
    .replace(/\s+/g, " ")
    .trim();
  return Array.from(text).slice(0, MAX_NAME_LENGTH).join("").trim();
};

export const createPerson = (name) => ({
  id: `p-${createRowId()}`,
  name: cleanName(name),
});

// Blank names, and names already there in any case, are ignored
export const addPerson = (people, name) => {
  const person = createPerson(name);
  const lower = person.name.toLowerCase();
  if (!lower || people.some((p) => p.name.toLowerCase() === lower)) {
    return people;
  }
  return [...people, person];
};

// Split on commas, semicolons, new lines, "&" and the word "and".
// No regex lookbehind, which older iPhones can't run.
const splitNames = (text) =>
  String(text ?? "")
    .split(/[,;\n\r&]/)
    .flatMap((part) => part.split(/(?:^|\s+)and(?=\s|$)/i));

// Add every name in the text
export const addPeople = (people, text) =>
  splitNames(text).reduce(addPerson, people);

export const removePerson = (people, id) =>
  people.filter((person) => person.id !== id);

// Turn the saved people string into usable people, dropping anything broken
export const parsePeople = (text) => {
  let saved;
  try {
    saved = JSON.parse(text);
  } catch {
    return [];
  }
  if (!Array.isArray(saved)) return [];

  const ids = new Set();
  return saved.reduce((people, entry) => {
    const { id, name } = entry ?? {};
    if (typeof id !== "string" || !id || ids.has(id)) return people;
    if (typeof name !== "string" || !cleanName(name)) return people;
    ids.add(id);
    return [...people, { id, name: cleanName(name) }];
  }, []);
};

// People for a bill saved before there was a people list. If it was split more
// ways than there are names, fill in the rest so the split stays the same.
export const peopleFromOldBill = (contributors, splitDivisor) => {
  let people = addPeople([], contributors);
  if (people.length === 0) return people;

  const count = Math.min(Math.floor(splitDivisor), MAX_PLACEHOLDER_PEOPLE);
  for (let n = people.length + 1; people.length < count; n++) {
    people = addPerson(people, `Person ${n}`);
  }
  return people;
};

export const joinNames = (people) =>
  people.map((person) => person.name).join(", ");

// Names set the even split once there are two of them
export const evenSplitCount = (people, splitDivisor) =>
  people.length >= 2 ? people.length : splitDivisor;

const isListed = (row, id) =>
  Array.isArray(row.sharedBy) && row.sharedBy.includes(id);

export const hasItems = (rowData, id) =>
  rowData.some((row) => isListed(row, id));

// Rows that listed the person are replaced, the rest are returned as they are
export const removeFromRows = (rowData, id) =>
  rowData.map((row) =>
    isListed(row, id)
      ? { ...row, sharedBy: row.sharedBy.filter((other) => other !== id) }
      : row
  );
