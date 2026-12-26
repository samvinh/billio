import { act, fireEvent, render, screen } from "@testing-library/react";
import Calculator from "./Calculator";
import { loadPdfMake } from "../../utils/loadPdfMake";

jest.mock("../../utils/loadPdfMake", () => ({ loadPdfMake: jest.fn() }));

beforeEach(() => {
  window.localStorage.clear();
  loadPdfMake.mockResolvedValue({});
});
afterEach(() => jest.restoreAllMocks());

const rows = [{ id: "1", qty: 1, name: "Dinner", price: 80 }];
const saved = (key) => window.localStorage.getItem(key);
const settle = () =>
  act(() => new Promise((resolve) => setTimeout(resolve, 50)));
// A tip button's name goes on to say its amount
const named = (name) =>
  /^\d+%$/.test(name) ? new RegExp(`^${name}(,|$)`) : name;
const button = (name) => screen.getByRole("button", { name: named(name) });
const queryButton = (name) => screen.queryByRole("button", { name });
const tap = (name) => fireEvent.click(button(name));
const heading = () => button("Tax, tip and discount");
const load = async (values = {}) => {
  Object.entries({ rowData: JSON.stringify(rows), ...values }).forEach(
    ([key, value]) => window.localStorage.setItem(key, value)
  );
  const view = render(<Calculator />);
  await settle();
  fireEvent.click(heading());
  return view;
};
const summary = () => document.getElementById("bill-card-summary").textContent;
const lines = () =>
  [...document.querySelectorAll(".totals .money-line")].map(
    (line) => line.textContent
  );
const pressed = () =>
  ["15%", "18%", "20%", "Other"].filter(
    (name) => button(name).getAttribute("aria-pressed") === "true"
  );
const change = (label, value) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const count = () => document.querySelector("output").textContent;

test("starts folded, over totals that always show", () => {
  render(<Calculator />);
  expect(heading().getAttribute("aria-expanded")).toBe("false");
  expect(summary()).toBe("No tax or tip yet");
  expect(lines()).toEqual([
    "Subtotal$0.00",
    "Tax, 0%$0.00",
    "Tip$0.00",
    "Total$0.00",
  ]);
  tap("Tax, tip and discount");
  expect(heading().getAttribute("aria-expanded")).toBe("true");
});

test("sums itself up in one line", async () => {
  await load();
  change("State", "CA");
  tap("20%");
  expect(summary()).toBe("Tax 9.03% est. · Tip 20%");
  tap("+ Add discount");
  change("Discount percent", "10");
  expect(summary()).toBe("Tax 9.03% est. · Tip 20% · 10% off");
  tap("Tax in dollars");
  tap("Other");
  tap("Tip in dollars");
  expect(summary()).toBe("Tax $6.50 · Tip $16.00 · 10% off");
  expect(lines()).toEqual([
    "Subtotal$80.00",
    "Discount, 10%-$8.00",
    "Tax$6.50",
    "Tip$16.00",
    "Total$94.50",
  ]);
});

test("presses a tip button, and again for no tip", async () => {
  await load();
  expect(pressed()).toEqual([]);
  tap("18%");
  expect(pressed()).toEqual(["18%"]);
  expect(lines()).toContain("Tip, 18%$14.40");
  expect(saved("tip")).toBe("18");
  expect(saved("tipType")).toBe("percentage");
  tap("18%");
  expect(pressed()).toEqual([]);
  expect(lines()).toContain("Tip$0.00");
  expect(saved("tip")).toBe("0");
});

test("takes any other tip, in percent or dollars", async () => {
  await load();
  tap("15%");
  tap("Other");
  expect(pressed()).toEqual(["Other"]);
  const field = screen.getByLabelText("Tip percent");
  expect(field.value).toBe("15");
  // Stays open, on the same field, while passing through a button's value
  change("Tip percent", "2");
  change("Tip percent", "20");
  expect(screen.getByLabelText("Tip percent")).toBe(field);
  change("Tip percent", "12.5");
  expect(lines()).toContain("Tip, 12.5%$10.00");

  tap("Tip in dollars");
  expect(screen.getByLabelText("Tip amount").value).toBe("10");
  expect(lines()).toContain("Tip$10.00");
  change("Tip amount", "12.34");
  tap("Tip as a percentage");
  expect(screen.getByLabelText("Tip percent").value).toBe("15.43");

  change("Tip percent", "-5");
  expect(screen.getByText("Enter 0 or more")).toBeTruthy();
  tap("20%");
  expect(pressed()).toEqual(["20%"]);
  expect(screen.queryByLabelText("Tip percent")).toBeNull();
});

test.each([
  ["0", "absolute"],
  ["", "absolute"],
  ["0", "percentage"],
])("opens Other empty and in percent with a tip of %p (%s)", async (tip, t) => {
  await load({ tip, tipType: t });
  tap("Other");
  expect(screen.getByLabelText("Tip percent").value).toBe("");
  expect(saved("tipType")).toBe("percentage");
});

test("keeps the unit just picked when Other is tapped again", async () => {
  await load();
  tap("Other");
  tap("Tip in dollars");
  tap("Other");
  expect(screen.getByLabelText("Tip amount").value).toBe("");
  expect(saved("tipType")).toBe("absolute");
});

test("won't turn a dollar tip into a percentage of nothing", async () => {
  await load({ rowData: "[]", tip: "5" });
  tap("Tip as a percentage");
  expect(screen.getByLabelText("Tip amount").value).toBe("5");
  expect(screen.getByText("Add items to use a percentage")).toBeTruthy();
});

test.each([
  ["percentage 20", "20", "percentage", ["20%"], null, "Tip, 20%$16.00"],
  [
    "percentage 17.5",
    "17.5",
    "percentage",
    ["Other"],
    "17.5",
    "Tip, 17.5%$14.00",
  ],
  ["dollars 12.34", "12.34", "absolute", ["Other"], "12.34", "Tip$12.34"],
  ["none", "0", "absolute", [], null, "Tip$0.00"],
])("opens an old saved tip: %s", async (_, tip, tipType, on, value, line) => {
  await load({ tip, tipType });
  expect(pressed()).toEqual(on);
  const field = screen.queryByLabelText(/^Tip (percent|amount)$/);
  expect(field && field.value).toBe(value);
  expect(lines()).toContain(line);
  expect(saved("tip")).toBe(tip);
  expect(saved("tipType")).toBe(tipType);
});

test("adds and removes a discount", async () => {
  await load();
  expect(screen.queryByLabelText("Discount percent")).toBeNull();
  tap("+ Add discount");
  const field = screen.getByLabelText("Discount percent");
  expect(field.value).toBe("");
  expect(document.activeElement).toBe(field);
  expect(screen.queryByText("Enter a number from 0 to 100")).toBeNull();
  change("Discount percent", "0");
  expect(field.value).toBe("0");
  change("Discount percent", "150");
  expect(screen.getByText("Enter a number from 0 to 100")).toBeTruthy();
  expect(lines()).toContain("Discount, 100%-$80.00");
  expect(lines()).toContain("Total$0.00");
  change("Discount percent", "25");
  expect(lines()).toContain("Discount, 25%-$20.00");
  tap("Remove");
  expect(screen.queryByLabelText("Discount percent")).toBeNull();
  expect(button("+ Add discount")).toBeTruthy();
  expect(saved("discountPercentage")).toBe("0");
  expect(lines()).toContain("Total$80.00");
});

test("shows a saved discount open", async () => {
  await load({ discountPercentage: "10" });
  expect(screen.getByLabelText("Discount percent").value).toBe("10");
});

test("counts people up and down while fewer than two are named", async () => {
  await load();
  expect(count()).toBe("1");
  expect(button("Fewer people").disabled).toBe(true);
  tap("More people");
  tap("More people");
  expect(count()).toBe("3");
  expect(saved("splitDivisor")).toBe("3");
  expect(lines().slice(-4)).toEqual([
    "Total$80.00",
    "Split 3-ways",
    "2 pay$26.67",
    "1 pays$26.66",
  ]);
  tap("Fewer people");
  expect(count()).toBe("2");
  expect(lines()).toContain("Split 2-ways$40.00");
});

test.each([
  ["50", "49", "51"],
  ["2.5", "2", "3"],
  ["0", null, "1"],
])("steps from a saved count of %s", async (splitDivisor, down, up) => {
  const view = await load({ splitDivisor });
  expect(count()).toBe(splitDivisor);
  if (down) {
    tap("Fewer people");
    expect(count()).toBe(down);
  } else {
    expect(button("Fewer people").disabled).toBe(true);
  }
  view.unmount();
  await load({ splitDivisor });
  tap("More people");
  expect(count()).toBe(up);
});

test("Cancel leaves Select and deletes nothing", async () => {
  await load();
  const confirm = jest.spyOn(window, "confirm");
  tap("Select");
  expect(queryButton("Cancel")).toBeNull();
  const boxes = await screen.findAllByRole("checkbox", { name: /row/i });
  fireEvent.click(boxes[0]);
  await settle();
  expect(button("Delete 1")).toBeTruthy();
  tap("Cancel");
  await settle();
  expect(button("Select")).toBeTruthy();
  expect(confirm).not.toHaveBeenCalled();
  expect(JSON.parse(saved("rowData"))).toEqual(rows);
  tap("Select");
  await settle();
  expect(queryButton("Cancel")).toBeNull();
});

test("shows each tip in dollars, the same as the tip charged", async () => {
  await load({
    rowData: JSON.stringify([{ id: "1", qty: 3, price: 36.67 }]),
    discountPercentage: "10",
  });
  const names = () =>
    ["15%", "18%", "20%"].map((name) =>
      button(name).getAttribute("aria-label")
    );
  expect(names()).toEqual(["15%, $16.50", "18%, $19.80", "20%, $22.00"]);
  expect(button("18%").textContent).toBe("18%$19.80");
  tap("18%");
  expect(lines()).toContain("Tip, 18%$19.80");
  expect(button("Other").textContent).toBe("Other");
});

test.each([
  ["nothing to tip on", []],
  ["an amount too long to fit", [{ id: "1", qty: 1, price: 800000 }]],
])("shows only the percentages with %s", async (_, rows) => {
  await load({ rowData: JSON.stringify(rows) });
  expect(button("20%").textContent).toBe("20%");
  expect(button("20%").hasAttribute("aria-label")).toBe(false);
});
