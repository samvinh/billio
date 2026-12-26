import { act, fireEvent, render, screen } from "@testing-library/react";
import Calculator from "./Calculator";
import { loadPdfMake } from "../../utils/loadPdfMake";

jest.mock("../../utils/loadPdfMake", () => ({ loadPdfMake: jest.fn() }));

beforeEach(() => {
  window.localStorage.clear();
  loadPdfMake.mockResolvedValue({});
});
afterEach(() => jest.restoreAllMocks());

const rows = [
  { id: "1", qty: 1, name: "Stew", price: 27, sharedBy: ["p0"] },
  { id: "2", qty: 1, name: "Cola", price: 3, sharedBy: ["p1"] },
];
const people = [
  { id: "p0", name: "Alex" },
  { id: "p1", name: "Bo" },
];
const settle = () =>
  act(() => new Promise((resolve) => setTimeout(resolve, 50)));
const load = async (values = {}) => {
  Object.entries({ rowData: JSON.stringify(rows), ...values }).forEach(
    ([key, value]) => window.localStorage.setItem(key, value)
  );
  const view = render(<Calculator />);
  await settle();
  return view;
};
const fold = () =>
  screen.getByRole("button", { name: "Tax, tip and discount" });
const button = (name) => screen.getByRole("button", { name });
const amount = () => screen.getByLabelText("Fee amount");
const type = (value) => fireEvent.change(amount(), { target: { value } });
const lines = () =>
  [...document.querySelectorAll(".totals .money-line")].map(
    (line) => line.textContent
  );
const summary = () => document.getElementById("bill-card-summary").textContent;
const saved = () => window.localStorage.getItem("fees");

test("opens an older bill unchanged", async () => {
  await load({ tip: "5" });
  expect(lines()).toEqual([
    "Subtotal$30.00",
    "Tax, 0%$0.00",
    "Tip$5.00",
    "Total$35.00",
  ]);
  expect(summary()).toBe("Tax 0% · Tip $5.00");
  expect(saved()).toBe("0");
});

test("adds, edits, saves and removes a fee", async () => {
  const view = await load();
  expect(summary()).toBe("No tax or tip yet");
  fireEvent.click(fold());
  fireEvent.click(button("+ Add fee"));
  expect(document.activeElement).toBe(amount());
  type("3.42");
  expect(lines().slice(1)).toEqual([
    "Tax, 0%$0.00",
    "Fees$3.42",
    "Tip$0.00",
    "Total$33.42",
  ]);
  expect(summary()).toBe("Tax 0% · Tip $0.00 · Fees $3.42");
  expect(saved()).toBe("3.42");

  view.unmount();
  await load();
  expect(lines()).toContain("Fees$3.42");
  fireEvent.click(fold());
  type("-1");
  screen.getByText("Enter 0 or more");
  expect(lines()).toContain("Total$30.00");
  type("");
  button("Remove fees"); // stays open while retyped
  fireEvent.click(button("Remove fees"));
  expect(lines().join()).not.toMatch("Fees");
  button("+ Add fee");
  expect(saved()).toBe("0");
});

test.each(["abc", "-4", "Infinity", "1e400"])(
  "ignores a saved fee of %p",
  async (fees) => {
    await load({ fees });
    expect(lines()).toContain("Total$30.00");
    expect(saved()).toBe("0");
  }
);

test("is dropped by Clear all", async () => {
  jest.spyOn(window, "confirm").mockReturnValue(true);
  await load({ fees: "3" });
  fireEvent.click(button("Clear all"));
  await settle();
  expect(lines().join()).not.toMatch("Fees");
  expect(saved()).toBe("0");
});

test("shows each person's share of it by item", async () => {
  await load({
    fees: "3",
    people: JSON.stringify(people),
    splitMode: "item",
  });
  fireEvent.click(button(/^Bo/));
  const details = document.querySelector(".owes-details").textContent;
  expect(details).toBe("Items$3.00Tax$0.00Fees$0.30Tip$0.00");
});
