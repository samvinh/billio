import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import Calculator from "./Calculator";
import { handleSetSharedBy } from "../../handlers/handlers";
import { loadPdfMake } from "../../utils/loadPdfMake";

jest.mock("../../utils/loadPdfMake", () => ({ loadPdfMake: jest.fn() }));

beforeEach(() => {
  window.localStorage.clear();
  loadPdfMake.mockReset();
  loadPdfMake.mockResolvedValue({});
});

afterEach(() => jest.restoreAllMocks());

const save = (values) =>
  Object.entries(values).forEach(([key, value]) =>
    window.localStorage.setItem(key, value)
  );
const saved = (key) => window.localStorage.getItem(key);
const savedRows = () => JSON.parse(saved("rowData"));
const savedNames = () => JSON.parse(saved("people")).map((p) => p.name);
const chips = () =>
  screen
    .queryAllByRole("button", { name: /^Remove / })
    .map((chip) => chip.getAttribute("aria-label").slice(7));
const button = (name) => screen.getByRole("button", { name });
const field = () => screen.getByLabelText("Add a name");
const type = (value) => fireEvent.change(field(), { target: { value } });
// Found by its class: it is folded away until the card is opened
const peopleRow = () => document.querySelector(".people-count");
const count = () => peopleRow().querySelector("output").textContent;
const lines = () =>
  [...document.querySelectorAll(".totals .money-line")].map(
    (line) => line.textContent
  );
const owed = () =>
  [...document.querySelectorAll(".owes-total")].map((e) => e.textContent);
const gridReady = () =>
  waitFor(() => expect(document.querySelector(".ag-row")).toBeTruthy());
const settle = () =>
  act(() => new Promise((resolve) => setTimeout(resolve, 50)));

const threePeople = JSON.stringify([
  { id: "a", name: "Alex" },
  { id: "b", name: "Bo" },
  { id: "c", name: "Cy" },
]);
const rows = [
  { id: "1", qty: 1, name: "Pizza", price: 20, sharedBy: ["a", "b"] },
  { id: "2", qty: 1, name: "Tea", price: 4, sharedBy: ["a"] },
];

test("moves an old bill over once, keeping its split", async () => {
  save({
    contributors: "Alex & Bo",
    splitDivisor: "4",
    rowData: JSON.stringify([{ id: "1", qty: 1, price: 20 }]),
  });
  const first = render(<Calculator />);
  const moved = ["Alex", "Bo", "Person 3", "Person 4"];

  expect(chips()).toEqual(moved);
  expect(owed()).toEqual(Array(4).fill("$5.00"));
  expect(savedNames()).toEqual(moved);
  expect(saved("contributors")).toBe("Alex, Bo, Person 3, Person 4");
  await settle();
  const people = saved("people");
  first.unmount();

  render(<Calculator />);
  await settle();
  expect(chips()).toEqual(moved);
  expect(saved("people")).toBe(people);
  expect(lines()).toContain("Subtotal$20.00");
});

test("never converts the old text once people have been saved", () => {
  save({ people: "[]", contributors: "Alex, Bo", splitDivisor: "3" });
  render(<Calculator />);
  expect(chips()).toEqual([]);
  expect(count()).toBe("3");
});

test("keeps the numeric split when an old bill has no names", () => {
  save({ contributors: " , ", splitDivisor: "3" });
  render(<Calculator />);
  expect(chips()).toEqual([]);
  expect(saved("people")).toBe("[]");
  expect(lines()).toContain("Split 3-ways$0.00");
});

test("adds names with the button or return, and stays ready for more", () => {
  render(<Calculator />);
  expect(field().getAttribute("autocapitalize")).toBe("words");
  expect(field().getAttribute("autocomplete")).toBe("off");
  expect(field().getAttribute("enterkeyhint")).toBe("done");
  expect(peopleRow()).toBeTruthy();

  type("Alex");
  // Pressing Add must not take focus from the field
  expect(fireEvent.mouseDown(button("Add"))).toBe(false);
  fireEvent.click(button("Add"));
  expect(chips()).toEqual(["Alex"]);
  expect(field().value).toBe("");
  expect(document.activeElement).toBe(field());
  expect(peopleRow()).toBeTruthy();

  type("Bo,  alex , Cy");
  fireEvent.submit(field().closest("form")); // what the return key does
  expect(chips()).toEqual(["Alex", "Bo", "Cy"]);
  expect(document.activeElement).toBe(field());
  expect(peopleRow()).toBeNull();
  expect(owed()).toEqual(Array(3).fill("$0.00"));
  expect(savedNames()).toEqual(["Alex", "Bo", "Cy"]);
  expect(saved("contributors")).toBe("Alex, Bo, Cy");
});

test("removes someone with no items without asking", async () => {
  save({ people: threePeople, rowData: JSON.stringify(rows) });
  const confirm = jest.spyOn(window, "confirm");
  render(<Calculator />);
  await gridReady();

  fireEvent.click(button("Remove Cy"));
  expect(confirm).not.toHaveBeenCalled();
  expect(chips()).toEqual(["Alex", "Bo"]);
  expect(savedNames()).toEqual(["Alex", "Bo"]);
});

test("asks before removing someone on an item, and takes them off", async () => {
  save({ people: threePeople, rowData: JSON.stringify(rows) });
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  const first = render(<Calculator />);
  await gridReady();

  fireEvent.click(button("Remove Alex"));
  expect(confirm).toHaveBeenCalledWith(
    "Remove Alex? Items only they had will go back to everyone."
  );
  expect(chips()).toEqual(["Alex", "Bo", "Cy"]);
  expect(savedRows()).toEqual(rows);

  confirm.mockReturnValue(true);
  fireEvent.click(button("Remove Alex"));
  await settle(); // let any late grid events run
  const expected = [
    { ...rows[0], sharedBy: ["b"] },
    { ...rows[1], sharedBy: [] },
  ];
  expect(chips()).toEqual(["Bo", "Cy"]);
  expect(savedRows()).toEqual(expected);

  // Another sync from the grid must not bring the old rows back
  fireEvent.click(button("+ Add item"));
  await settle();
  expect(savedRows().slice(0, 2)).toEqual(expected);

  first.unmount();
  render(<Calculator />);
  await settle();
  expect(chips()).toEqual(["Bo", "Cy"]);
  expect(savedRows().slice(0, 2)).toEqual(expected);
});

test("handleSetSharedBy updates one row through the grid, then syncs", () => {
  const calls = [];
  const data = [{ id: "1", qty: 1 }, { id: "2" }];
  const api = {
    stopEditing: () => calls.push("stop"),
    forEachNode: (fn) => data.forEach((row) => fn({ data: row })),
    applyTransaction: (change) => calls.push(change),
  };

  handleSetSharedBy({ current: { api } }, () => calls.push("sync"))("1", ["a"]);

  expect(calls).toEqual([
    "stop",
    { update: [{ id: "1", qty: 1, sharedBy: ["a"] }] },
    "sync",
  ]);
  expect(data[0]).toEqual({ id: "1", qty: 1 });
});

test("Clear All resets people and split mode but keeps item costs", async () => {
  save({
    people: threePeople,
    splitMode: "item",
    showItemCosts: "true",
    rowData: JSON.stringify(rows),
  });
  jest.spyOn(window, "confirm").mockReturnValue(true);
  const first = render(<Calculator />);
  await gridReady();
  expect(saved("splitMode")).toBe("item");

  fireEvent.click(button("Clear all"));
  await settle();
  expect(chips()).toEqual([]);
  expect(saved("people")).toBe("[]");
  expect(saved("splitMode")).toBe("even");
  expect(saved("showItemCosts")).toBe("true");
  expect(saved("rowData")).toBe("[]");

  first.unmount();
  render(<Calculator />);
  expect(chips()).toEqual([]);
  expect(saved("showItemCosts")).toBe("true");
});

// An empty bill: nothing in state changes, so no effect rewrites the value
test("Clear All on an untouched bill still keeps item costs", () => {
  save({ showItemCosts: "true" });
  jest.spyOn(window, "confirm").mockReturnValue(true);
  render(<Calculator />);
  fireEvent.click(button("Clear all"));
  expect(saved("showItemCosts")).toBe("true");
});

test.each([
  [{}, "even", "false"],
  [{ splitMode: "bogus", showItemCosts: "yes" }, "even", "false"],
  [{ splitMode: "item", showItemCosts: "true" }, "item", "true"],
])("loads %p and keeps it over a reload", (values, splitMode, showCosts) => {
  save(values);
  render(<Calculator />).unmount();
  render(<Calculator />);
  expect(saved("splitMode")).toBe(splitMode);
  expect(saved("showItemCosts")).toBe(showCosts);
});

test("updates the totals when an option changes with no rows", () => {
  render(<Calculator />);
  fireEvent.click(button("Tax, tip and discount"));
  fireEvent.click(button("Other"));
  fireEvent.click(button("Tip in dollars"));
  const tip = document.getElementById("tip");
  fireEvent.change(tip, { target: { value: "5" } });
  expect(lines()).toContain("Total$5.00");
  fireEvent.change(tip, { target: { value: "" } });
  expect(lines()).toContain("Total$0.00");
});

test("puts the names and matching totals on the PDF", async () => {
  save({
    people: threePeople,
    tip: "25",
    tipType: "percentage",
    rowData: JSON.stringify(rows),
  });
  const createPdf = jest.fn(() => ({ download: () => {} }));
  loadPdfMake.mockResolvedValue({ createPdf });
  render(<Calculator />);
  await act(async () => fireEvent.click(button("Export PDF")));

  const text = JSON.stringify(createPdf.mock.calls[0][0]);
  expect(text).toContain("Bill with Alex, Bo and Cy");
  expect(text).toContain("Tip (25%)");
  // The people's own section takes the place of the split rows
  expect(text).not.toContain("Split 3-ways");
  expect(text).toContain("Who owes what");
  expect(text.match(/"\$10\.00"/g)).toHaveLength(3);
});

test.each(["false", "true"])(
  "puts the amounts on screen on the PDF (item costs %s)",
  async (showItemCosts) => {
    save({
      people: threePeople,
      splitMode: "item",
      showItemCosts,
      tip: "20",
      tipType: "percentage",
      rowData: JSON.stringify(rows),
    });
    const createPdf = jest.fn(() => ({ download: () => {} }));
    loadPdfMake.mockResolvedValue({ createPdf });
    render(<Calculator />);
    await gridReady();
    await act(async () => fireEvent.click(button("Export PDF")));

    const { content } = createPdf.mock.calls[0][0];
    const blocks = content[1].table.body.slice(1);
    expect(blocks.map(([cell]) => cell.stack[0].columns[1].text)).toEqual(
      owed()
    );
    // Page 1 is amounts only; the items follow, whatever the switch says
    expect(JSON.stringify(content[1])).not.toContain("Pizza");
    expect(content[3].pageBreak).toBe("before");
    expect(JSON.stringify(content[3])).toContain("Pizza");
  }
);
