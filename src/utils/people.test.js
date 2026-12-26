import {
  addPeople,
  addPerson,
  createPerson,
  evenSplitCount,
  hasItems,
  joinNames,
  parsePeople,
  peopleFromOldBill,
  removeFromRows,
  removePerson,
} from "./people";

const names = (people) => people.map((person) => person.name);

test("createPerson gives every person a unique string id", () => {
  const ids = Array.from({ length: 100 }, () => createPerson("A").id);
  ids.forEach((id) => expect(typeof id).toBe("string"));
  expect(new Set(ids).size).toBe(100);
});

test("addPerson tidies the name and leaves the list alone", () => {
  const people = [];
  expect(names(addPerson(people, "  Mary \n  Jane  "))).toEqual(["Mary Jane"]);
  expect(people).toEqual([]);
  expect(names(addPerson([], "x".repeat(40)))).toEqual(["x".repeat(30)]);
  expect(names(addPerson([], "\u{1F355}".repeat(31)))).toEqual([
    "\u{1F355}".repeat(30),
  ]);
});

test.each(["", "   ", undefined, "ALEX", " alex "])(
  "addPerson ignores %p when Alex is there",
  (name) => {
    const people = addPerson([], "Alex");
    expect(addPerson(people, name)).toBe(people);
  }
);

test.each([
  ["Alex, Bo", ["Alex", "Bo"]],
  ["Alex;Bo\nCy & Di and Ed", ["Alex", "Bo", "Cy", "Di", "Ed"]],
  ["Alex,and Bo AND Cy and", ["Alex", "Bo", "Cy"]],
  ["Andy and Sandra Anders", ["Andy", "Sandra Anders"]],
  ["And\u00e9, Rand", ["And\u00e9", "Rand"]],
  ["Alex, alex, , ALEX", ["Alex"]],
  [" , & and ", []],
  [null, []],
])("addPeople reads %p", (text, expected) => {
  expect(names(addPeople([], text))).toEqual(expected);
});

test("removePerson removes by id", () => {
  const people = addPeople([], "Alex, Bo");
  expect(names(removePerson(people, people[0].id))).toEqual(["Bo"]);
  expect(people).toHaveLength(2);
});

test.each([null, "", "nope", "{}", "5", '"x"', "null"])(
  "parsePeople returns nobody for %p",
  (text) => {
    expect(parsePeople(text)).toEqual([]);
  }
);

test("parsePeople drops broken entries and repeated ids", () => {
  const saved = [
    null,
    5,
    "x",
    [],
    { id: 1, name: "Number" },
    { id: "", name: "Blank id" },
    { id: "n", name: "   " },
    { id: "m" },
    { id: "a", name: "Alex", extra: true },
    { id: "a", name: "Again" },
    { id: "b", name: " Bo " },
  ];
  expect(parsePeople(JSON.stringify(saved))).toEqual([
    { id: "a", name: "Alex" },
    { id: "b", name: "Bo" },
  ]);
});

test.each([
  ["Alex & Bo", 4, ["Alex", "Bo", "Person 3", "Person 4"]],
  ["Alex", 1, ["Alex"]],
  ["Alex, Bo, Cy", 2, ["Alex", "Bo", "Cy"]],
  ["Person 3, Bo", 3, ["Person 3", "Bo", "Person 4"]],
  ["Alex", 2.5, ["Alex", "Person 2"]],
  ["", 4, []],
  [null, 4, []],
])("moves %p split %p ways", (text, divisor, expected) => {
  expect(names(peopleFromOldBill(text, divisor))).toEqual(expected);
});

test("adds at most 20 people to an old bill", () => {
  expect(peopleFromOldBill("Alex", 500)).toHaveLength(20);
});

test("joins names and counts the even split", () => {
  const people = addPeople([], "Alex, Bo, Cy");
  expect(joinNames(people)).toBe("Alex, Bo, Cy");
  expect(evenSplitCount(people, 7)).toBe(3);
  expect(evenSplitCount(people.slice(0, 1), 7)).toBe(7);
  expect(evenSplitCount([], "")).toBe("");
});

test("removeFromRows replaces only the rows that listed the person", () => {
  const rows = [
    { id: "1", sharedBy: ["a", "b"] },
    { id: "2", sharedBy: ["a"] },
    { id: "3", sharedBy: ["b"] },
    { id: "4" },
  ];
  const before = JSON.stringify(rows);
  const result = removeFromRows(rows, "a");

  expect(result.map((row) => row.sharedBy)).toEqual([
    ["b"],
    [],
    ["b"],
    undefined,
  ]);
  expect(result[2]).toBe(rows[2]);
  expect(result[3]).toBe(rows[3]);
  expect(JSON.stringify(rows)).toBe(before);
  expect(hasItems(rows, "a")).toBe(true);
  expect(hasItems(result, "a")).toBe(false);
});
