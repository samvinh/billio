import { act, fireEvent, render, screen, within } from "@testing-library/react";
import Calculator from "./Calculator";
import { loadPdfMake } from "../../utils/loadPdfMake";

jest.mock("../../utils/loadPdfMake", () => ({ loadPdfMake: jest.fn() }));

beforeEach(() => {
  window.localStorage.clear();
  loadPdfMake.mockResolvedValue({});
});
afterEach(() => jest.restoreAllMocks());

const people = [
  { id: "a", name: "Alex" },
  { id: "b", name: "Bo" },
  { id: "c", name: "Cy" },
];
const rows = [
  { id: "1", qty: 1, name: "Pizza", price: 20 },
  { id: "2", qty: 1, name: "Salad", price: 12, sharedBy: ["b"] },
  { id: "3", qty: 1, name: "Wine", price: 18 },
];

const settle = () =>
  act(() => new Promise((resolve) => setTimeout(resolve, 50)));
const load = async (values = {}) => {
  Object.entries({
    people: JSON.stringify(people),
    rowData: JSON.stringify(rows),
    discountPercentage: "10",
    taxPercentage: "8",
    tip: "20",
    tipType: "percentage",
    splitMode: "item",
    ...values,
  }).forEach(([key, value]) => window.localStorage.setItem(key, value));
  const view = render(<Calculator />);
  await settle();
  return view;
};

const saved = (key) => window.localStorage.getItem(key);
const sharedBy = (id) =>
  JSON.parse(saved("rowData")).find((row) => row.id === id).sharedBy;
const button = (name) => screen.getByRole("button", { name });
const tap = async (name) => {
  fireEvent.click(button(name));
  await settle();
};
const pressed = (item) =>
  screen
    .getAllByRole("button", { name: new RegExp(`^${item}: `) })
    .filter((b) => b.getAttribute("aria-pressed") === "true")
    .map((b) => b.textContent);
const section = (name) => screen.queryByRole("region", { name });
const owes = () => section("Who owes what");
const personItems = () => within(owes()).getAllByRole("listitem");
const personRows = () => personItems().map((li) => li.firstChild.textContent);
const personButton = (name) =>
  within(owes()).getByRole("button", { name: new RegExp(`^${name}`) });
const costs = () => within(owes()).getByLabelText("Show item costs");
const lines = (element) =>
  [...element.querySelectorAll(".money-line")].map((line) => line.textContent);

test("splits by item, and follows the buttons", async () => {
  await load();
  expect(personRows()).toEqual(["Alex$14.85", "Bo$28.91", "Cy$14.84"]);
  expect(lines(owes())).toEqual(["Shares add up to $58.60"]);
  expect(owes().textContent).toContain("Shares add up to $58.60");
  expect(screen.queryByText(/ways/)).toBeNull();

  await tap("Pizza: Alex");
  expect(sharedBy("1")).toEqual(["a"]);
  expect(personRows()).toEqual(["Alex$30.47", "Bo$21.10", "Cy$7.03"]);
  expect(owes().textContent).toContain("Shares add up to $58.60");
});

test("follows the Everyone rules", async () => {
  await load();
  expect(pressed("Pizza")).toEqual(["All"]);
  expect(pressed("Salad")).toEqual(["Bo"]);

  await tap("Pizza: Cy");
  expect(pressed("Pizza")).toEqual(["Cy"]);
  await tap("Pizza: Alex");
  expect(pressed("Pizza")).toEqual(["Alex", "Cy"]);
  expect(sharedBy("1")).toEqual(["a", "c"]);
  await tap("Pizza: Bo"); // everybody
  expect(pressed("Pizza")).toEqual(["All"]);
  expect(sharedBy("1")).toEqual([]);
  await tap("Salad: Bo"); // nobody left
  expect(sharedBy("2")).toEqual([]);
  await tap("Wine: Bo");
  await tap("Wine: Everyone");
  expect(sharedBy("3")).toEqual([]);
  expect(JSON.parse(saved("rowData")).map((r) => r.id)).toEqual([
    "1",
    "2",
    "3",
  ]);
});

test("changing who had an item keeps ticks and open rows", async () => {
  await load();
  await tap("Select");
  const boxes = await screen.findAllByRole("checkbox", { name: /row/i });
  fireEvent.click(boxes[1]);
  fireEvent.click(button("Tax, tip and discount"));
  fireEvent.click(personButton("Bo"));
  await tap("Pizza: Alex");

  const fold = button("Tax, tip and discount");
  expect(fold.getAttribute("aria-expanded")).toBe("true");
  expect(lines(personItems()[1])).toContain("Items$18.00");
  const after = screen.getAllByRole("checkbox", { name: /row/i });
  expect(after[1].checked).toBe(true);
});

test("opens one person at a time, showing four amounts", async () => {
  await load();
  fireEvent.click(personButton("Alex"));
  expect(personButton("Alex").getAttribute("aria-expanded")).toBe("true");
  // Items 12.67 less 1.27, plus 0.91 tax and 2.54 tip, is 14.85
  expect(lines(personItems()[0])).toEqual([
    "Items$12.67",
    "Discount-$1.27",
    "Tax$0.91",
    "Tip$2.54",
  ]);
  fireEvent.click(personButton("Bo"));
  expect(personButton("Alex").getAttribute("aria-expanded")).toBe("false");
  expect(lines(personItems()[0])).toEqual([]);
  fireEvent.click(personButton("Bo"));
  expect(lines(personItems()[1])).toEqual([]);
});

test("leaves the discount line out when the bill has none", async () => {
  await load({ discountPercentage: "0" });
  fireEvent.click(personButton("Alex"));
  expect(lines(personItems()[0]).map((l) => l.split("$")[0])).toEqual([
    "Items",
    "Tax",
    "Tip",
  ]);
});

test("gives everyone a discount line when anyone has one", async () => {
  // A cent off 3 cents goes to one person only
  await load({
    rowData: JSON.stringify([{ id: "1", qty: 1, name: "Gum", price: 0.03 }]),
    discountPercentage: "33",
  });
  const discounts = ["Alex", "Bo", "Cy"].map((name, i) => {
    fireEvent.click(personButton(name));
    return lines(personItems()[i]).find((l) => l.startsWith("Discount"));
  });
  expect(discounts).toEqual([
    "Discount-$0.01",
    "Discount$0.00",
    "Discount$0.00",
  ]);
});

test("shows item costs when switched on, and remembers it", async () => {
  const view = await load();
  expect(costs().checked).toBe(false);
  fireEvent.click(costs());
  expect(saved("showItemCosts")).toBe("true");
  expect(lines(personItems()[0])).toEqual(["Pizza 1/3$6.67", "Wine 1/3$6.00"]);
  expect(lines(personItems()[1])).toEqual([
    "Pizza 1/3$6.67",
    "Salad$12.00",
    "Wine 1/3$6.00",
  ]);
  expect(lines(personItems()[2])[0]).toBe("Pizza 1/3$6.66");
  expect(owes().querySelector("hr")).toBeNull();

  fireEvent.click(personButton("Alex"));
  expect(lines(personItems()[0])).toHaveLength(6);
  expect(personItems()[0].querySelector("hr")).toBeTruthy();

  view.unmount();
  render(<Calculator />);
  expect(costs().checked).toBe(true);
});

test("says when someone has no items", async () => {
  await load({ showItemCosts: "true", rowData: JSON.stringify([rows[1]]) });
  expect(personItems()[0].textContent).toContain("No items");
});

test("leaves blank rows out until they have something in them", async () => {
  await load({ rowData: "[]", showItemCosts: "true" });
  const empty = "Add items above to choose who had them.";
  expect(screen.getByText(empty)).toBeTruthy();
  await tap("+ Add item");
  expect(screen.getByText(empty)).toBeTruthy();
  expect(personItems()[0].textContent).toContain("No items");
});

test("splits evenly, extra cents first, without opening rows", async () => {
  await load();
  await tap("Evenly");
  expect(saved("splitMode")).toBe("even");
  expect(button("Evenly").getAttribute("aria-pressed")).toBe("true");
  expect(button("By item").getAttribute("aria-pressed")).toBe("false");
  expect(section("Who had what?")).toBeNull();
  expect(personRows()).toEqual(["Alex$19.54", "Bo$19.53", "Cy$19.53"]);
  expect(
    within(owes())
      .getAllByRole("button")
      .map((b) => b.textContent)
  ).toEqual(["Text the split"]);
  expect(within(owes()).queryByLabelText("Show item costs")).toBeNull();
  expect(owes().textContent).toContain("Shares add up to $58.60");
  expect(screen.queryByText(/ways/)).toBeNull();
  await tap("By item");
  expect(section("Who had what?")).toBeTruthy();
});

test("Clear All keeps item costs on screen and resets the mode", async () => {
  jest.spyOn(window, "confirm").mockReturnValue(true);
  await load({ showItemCosts: "true" });
  await tap("Clear all");
  expect(saved("showItemCosts")).toBe("true");
  expect(saved("splitMode")).toBe("even");
  expect(owes()).toBeNull();

  const field = screen.getByLabelText("Add a name");
  fireEvent.change(field, { target: { value: "Alex, Bo" } });
  fireEvent.submit(field.closest("form"));
  expect(button("Evenly").getAttribute("aria-pressed")).toBe("true");
  await tap("By item");
  expect(costs().checked).toBe(true);
});

test("copes with fewer than two people, and with one coming back", async () => {
  jest.spyOn(window, "confirm").mockReturnValue(true);
  await load();
  await tap("Remove Cy");
  await tap("Remove Bo");
  ["Split the bill", "Who had what?", "Who owes what"].forEach((name) =>
    expect(section(name)).toBeNull()
  );
  const total = document.querySelector(".grand-total");
  expect(total.textContent).toBe("Total$58.60");
  await tap("Remove Alex");
  expect(owes()).toBeNull();

  const field = screen.getByLabelText("Add a name");
  fireEvent.change(field, { target: { value: "Dee, Eve" } });
  fireEvent.submit(field.closest("form"));
  expect(personRows()).toEqual(["Dee$29.30", "Eve$29.30"]);
});
