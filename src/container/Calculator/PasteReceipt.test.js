import React, { StrictMode } from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import Calculator from "./Calculator";
import { loadPdfMake } from "../../utils/loadPdfMake";
import { parseReceipt } from "../../utils/parseReceipt";

jest.mock("../../utils/loadPdfMake", () => ({ loadPdfMake: jest.fn() }));
jest.mock("../../utils/parseReceipt", () => ({ parseReceipt: jest.fn() }));

const found = (change) => ({
  items: [
    { name: "Burger", qty: 1, total: 12 },
    { name: "Tacos", qty: 3, total: 10 },
  ],
  discount: null,
  tax: 1.98,
  tip: 4,
  subtotal: 22,
  total: 27.98,
  problems: [],
  ...change,
});

beforeEach(() => {
  window.localStorage.clear();
  loadPdfMake.mockResolvedValue({});
  parseReceipt.mockReturnValue(found());
});
afterEach(() => {
  delete navigator.clipboard;
  delete window.visualViewport;
  jest.restoreAllMocks();
});

const settle = (wait = 50) =>
  act(() => new Promise((resolve) => setTimeout(resolve, wait)));
const load = async (values = {}, wrapper) => {
  Object.entries(values).forEach(([key, value]) =>
    window.localStorage.setItem(key, value)
  );
  const view = render(<Calculator />, { wrapper });
  await settle();
  return view;
};
const rows = (list) => ({ rowData: JSON.stringify(list) });
const soup = { id: "1", qty: 1, name: "Soup", price: 5 };

const button = (name) => screen.getByRole("button", { name });
const tap = (name) => fireEvent.click(button(name));
const dialog = () => screen.queryByRole("dialog");
const box = (label) => screen.getByLabelText(label);
const change = (label, value) =>
  fireEvent.change(box(label), { target: { value } });
const textBox = () => screen.queryByRole("textbox", { name: "Receipt text" });
const check = () => screen.getByRole("status").textContent;
const addButton = () => button(/^Add .* to bill$/);

const open = async () => {
  tap("Paste receipt");
  await screen.findByRole("dialog");
};
const read = async (text = "a receipt") => {
  await open();
  change("Receipt text", text);
  tap("Read receipt");
};
const add = async () => {
  fireEvent.click(addButton());
  await waitFor(() => expect(dialog()).toBeNull());
  await settle();
};

const saved = (key) => window.localStorage.getItem(key);
const summary = () =>
  JSON.parse(saved("rowData")).map((r) => [r.name ?? "", r.qty, r.price]);
const total = () => document.querySelector(".grand-total").textContent;
const stored = () => JSON.stringify({ ...window.localStorage });

test("opens with a how-to and reads only when there is text", async () => {
  await load();
  await open();
  screen.getByText(/In Photos, press and hold the receipt's text/);
  expect(button("Read receipt").disabled).toBe(true);
  change("Receipt text", "  \n ");
  expect(button("Read receipt").disabled).toBe(true);
  change("Receipt text", "Tea 2.00");
  expect(button("Read receipt").disabled).toBe(false);
  // No Paste button where the clipboard can't be read
  expect(screen.queryByRole("button", { name: "Paste" })).toBeNull();
});

test("is hidden while selecting", async () => {
  await load(rows([soup]));
  tap("Select");
  expect(screen.queryByRole("button", { name: "Paste receipt" })).toBeNull();
  tap("Done");
  button("Paste receipt");
});

test("reads the clipboard only on a tap, and fails quietly", async () => {
  const readText = jest.fn().mockRejectedValueOnce(new Error("denied"));
  readText.mockResolvedValue("Pie 3.00");
  Object.defineProperty(navigator, "clipboard", {
    value: { readText },
    configurable: true,
  });
  const alert = jest.spyOn(window, "alert").mockImplementation(() => {});
  await load();
  await open();
  expect(readText).not.toHaveBeenCalled();
  await act(async () => tap("Paste"));
  expect(textBox().value).toBe("");
  await act(async () => tap("Paste"));
  expect(textBox().value).toBe("Pie 3.00");
  expect(alert).not.toHaveBeenCalled();
});

test("adds everything at once", async () => {
  await load(rows([soup, { id: "z", qty: 1, price: 0 }]));
  await read("Burger 12.00");
  expect(parseReceipt).toHaveBeenLastCalledWith("Burger 12.00");
  expect(box("Item 1 name").value).toBe("Burger");
  expect(box("Item 2 quantity").value).toBe("3");
  expect(box("Item 2 total").value).toBe("10.00");
  expect(box("Tax").value).toBe("1.98");
  expect(box("Tip").value).toBe("4.00");
  expect(check()).toBe("Matches the receipt's total: $27.98");
  screen.getByText("$32.98"); // with the soup
  expect(addButton().textContent).toBe("Add 2 items to bill");

  await add();
  // The blank row is gone, and the uneven line is exact
  expect(summary()).toEqual([
    ["Soup", 1, 5],
    ["Burger", 1, 12],
    ["3 × Tacos", 1, 10],
  ]);
  expect(total()).toBe("Total$32.98");
  expect(saved("taxType")).toBe("absolute");
  expect(saved("taxAmount")).toBe("1.98");
  expect(saved("tipType")).toBe("absolute");
  expect(saved("tip")).toBe("4");
  await waitFor(() =>
    expect(document.activeElement).toBe(button("Paste receipt"))
  );
});

test("recomputes the check as things are edited, and never blocks", async () => {
  await load();
  await read();
  change("Item 1 total", "10");
  expect(check()).toBe(
    "Items come to $25.98, but the receipt says $27.98" +
      "$2.00 less than the receipt, counting tax, tip and discount." +
      "The lines add to $20.00; the receipt's subtotal is $22.00."
  );
  change("Tip", "7");
  expect(check()).toMatch(/\$28\.98.*\$1\.00 more/);
  tap("Remove tip");
  tap("Remove tax");
  expect(check()).toMatch(/^Items come to \$20\.00.*\$7\.98 less/);
  tap("+ Add tax");
  expect(document.activeElement).toBe(box("Tax"));
  change("Tax", "1.98");
  tap("+ Add discount");
  change("Discount", "1");
  expect(check()).toMatch(/\$20\.98/);

  tap("Remove item 2, Tacos");
  expect(screen.queryByLabelText("Item 2 name")).toBeNull();
  tap("+ Add a line");
  expect(document.activeElement).toBe(box("Item 2 name"));
  expect(addButton().textContent).toBe("Add 1 item to bill"); // still empty
  change("Item 2 name", "Cake");
  change("Item 2 total", "17");
  expect(check()).toBe("Matches the receipt's total: $27.98");
  change("Item 2 total", "1");
  expect(addButton().disabled).toBe(false);
});

test("says which boxes can't be read", async () => {
  await load();
  await read();
  change("Item 1 quantity", "0");
  change("Tax", "abc");
  expect(box("Item 1 quantity").getAttribute("aria-invalid")).toBe("true");
  screen.getByText(/Quantity: a whole number/);
  screen.getByText("Fix the marked boxes to add.");
  expect(addButton().disabled).toBe(true);
  change("Item 1 quantity", "2");
  change("Tax", "");
  expect(addButton().disabled).toBe(false);
});

const lead = () => document.querySelector(".receipt-lead").textContent;
const ticked = () => screen.queryByTestId("CheckCircleIcon") !== null;
const CALM = "Fix anything that's off, then add it to your bill.";
const LEADS = {
  "prices-unmatched":
    "Some prices may be next to the wrong items. Fix any that are off.",
  "sums-dont-match":
    "This doesn't quite match your receipt yet. Check the prices, tax and tip.",
  "no-total": "No total found, so check the prices against your receipt.",
  "too-long": "Only the first part of the text was read.",
  "new-code": "Check this against your receipt.",
};
const MATCH = "Matches the receipt's total: $27.98";

test("opens as an editor, with a check mark when there's no doubt", async () => {
  await load();
  await read();
  expect(lead()).toBe(CALM);
  expect(check()).toBe(MATCH);
  expect(ticked()).toBe(true);
});

test.each(Object.entries(LEADS))(
  "says one line for %s, and gives no check mark",
  async (code, sentence) => {
    parseReceipt.mockReturnValue(found({ problems: [code] }));
    await load();
    await read();
    expect(lead()).toBe(sentence);
    expect(check()).toBe(MATCH);
    expect(ticked()).toBe(false);
    expect(screen.queryByRole("alert")).toBeNull();
  }
);

test("says only the most important", async () => {
  const order = Object.keys(LEADS);
  await load();
  for (const [index, code] of order.entries()) {
    // This one and all the lesser ones, listed backwards
    parseReceipt.mockReturnValue(
      found({ problems: order.slice(index).reverse() })
    );
    await read(code);
    expect(lead()).toBe(LEADS[code]);
    tap("Cancel");
    await waitFor(() => expect(dialog()).toBeNull());
  }
});

test("has its own words for every code the reader can report", () => {
  const { PROBLEMS } = jest.requireActual("../../utils/parseReceipt");
  expect(Object.keys(LEADS)).toEqual(
    expect.arrayContaining(PROBLEMS.filter((code) => code !== "no-items"))
  );
});

test("selects a box's value when it's tapped", async () => {
  await load();
  await read();
  ["Item 1 name", "Item 1 quantity", "Item 1 total", "Tax"].forEach((label) => {
    const input = box(label);
    act(() => input.focus());
    input.setSelectionRange(1, 1); // where the tap would put the cursor
    fireEvent.click(input);
    expect([input.selectionStart, input.selectionEnd]).toEqual([
      0,
      input.value.length,
    ]);
    // A second tap places the cursor as usual
    input.setSelectionRange(1, 1);
    fireEvent.click(input);
    expect(input.selectionEnd).toBe(1);
  });
});

const pressReturn = (options) =>
  fireEvent.keyDown(document.activeElement, { key: "Enter", ...options });
const focused = () => document.activeElement.getAttribute("aria-label");

test("moves along with Return", async () => {
  await load();
  await read();
  act(() => box("Item 1 name").focus());
  pressReturn({ isComposing: true });
  expect(focused()).toBe("Item 1 name");
  pressReturn();
  expect(focused()).toBe("Item 1 total");
  pressReturn();
  expect(focused()).toBe("Item 2 name");
  pressReturn();
  pressReturn(); // the last one lets go
  expect(document.activeElement).not.toBe(box("Item 2 total"));
  act(() => box("Item 2 quantity").focus());
  pressReturn();
  expect(focused()).toBe("Item 2 name");
});

test("offers Next on a touch screen, whose number pad has no Return", async () => {
  window.matchMedia = (query) => ({
    matches: query === "(pointer: coarse)",
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
  });
  try {
    await load();
    await read();
    button("Back");
    act(() => box("Item 1 total").focus());
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    tap("Next");
    expect(focused()).toBe("Item 2 name");
    button("Back");
    act(() => box("Item 2 total").focus()); // nothing after it
    button("Back");
  } finally {
    delete window.matchMedia;
  }
});

test("removes a line in one tap, and can undo the last one", async () => {
  const confirm = jest.spyOn(window, "confirm");
  await load();
  await read();
  const list = () =>
    within(dialog())
      .getAllByRole("listitem")
      .map((li) => li.querySelector("textarea")?.value ?? li.textContent);

  tap("Remove item 1, Burger");
  expect(confirm).not.toHaveBeenCalled();
  expect(list()).toEqual(["Removed BurgerUndo", "Tacos"]);
  expect(document.activeElement).toBe(button("Undo removing Burger"));
  expect(addButton().textContent).toBe("Add 1 item to bill");
  tap("Undo removing Burger");
  expect(list()).toEqual(["Burger", "Tacos"]);

  // Only the last one removed comes back
  tap("Remove item 2, Tacos");
  expect(list()).toEqual(["Burger", "Removed TacosUndo"]);
  tap("Remove item 1, Burger");
  expect(list()).toEqual(["Removed BurgerUndo"]);
  tap("Undo removing Burger");
  expect(list()).toEqual(["Burger"]);
  await add();
  expect(summary()).toEqual([["Burger", 1, 12]]);
});

test("marks a missing price, and asks before adding it", async () => {
  parseReceipt.mockReturnValue(
    found({
      items: [
        { name: "Soup", qty: 1, total: null },
        { name: "", qty: 1, total: 4 },
      ],
    })
  );
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  await load();
  await read();
  expect(box("Item 1 total").getAttribute("aria-invalid")).toBe("true");
  expect(box("Item 2 total").getAttribute("aria-invalid")).toBe("false");
  expect(box("Item 2 name").getAttribute("aria-invalid")).toBe("true");
  expect(screen.getAllByText("Price missing")).toHaveLength(1);
  expect(screen.getAllByText("Name missing")).toHaveLength(1);

  fireEvent.click(addButton());
  expect(confirm).toHaveBeenCalledTimes(1);
  expect(confirm).toHaveBeenLastCalledWith("1 item has no price. Add anyway?");
  expect(dialog()).not.toBeNull();
  expect(summary()).toEqual([]);

  tap("+ Add a line"); // untouched, so neither marked nor counted
  change("Item 3 name", "Cake");
  fireEvent.click(addButton());
  expect(confirm).toHaveBeenLastCalledWith(
    "2 items have no price. Add anyway?"
  );
  confirm.mockReturnValue(true);
  await add();
  expect(summary()).toEqual([
    ["Soup", 1, 0],
    ["", 1, 4],
    ["Cake", 1, 0],
  ]);
});

test("adds without asking when only a name is missing", async () => {
  parseReceipt.mockReturnValue(
    found({ items: [{ name: "", qty: 1, total: 4 }] })
  );
  const confirm = jest.spyOn(window, "confirm");
  await load();
  await read();
  await add();
  expect(confirm).not.toHaveBeenCalled();
  expect(summary()).toEqual([["", 1, 4]]);
});

test.each([
  ["returns no items", () => found({ items: [], problems: ["no-items"] })],
  [
    "throws",
    () => {
      throw new Error("boom");
    },
  ],
])("keeps the text when the reader %s", async (_, reader) => {
  parseReceipt.mockImplementation(reader);
  await load();
  await read("gibberish");
  expect(screen.getByRole("alert").textContent).toMatch(/No items found/);
  expect(textBox().value).toBe("gibberish");
  change("Receipt text", "gibberish 2");
  expect(screen.queryByRole("alert")).toBeNull();
});

test("goes back to the text, keeping corrections for the same text", async () => {
  await load();
  await read("first");
  change("Item 1 name", "Fixed");
  tap("Back");
  expect(textBox().value).toBe("first");
  tap("Read receipt");
  expect(box("Item 1 name").value).toBe("Fixed");
  tap("Back");
  change("Receipt text", "second");
  tap("Read receipt");
  expect(box("Item 1 name").value).toBe("Burger");
});

test.each([
  ["Cancel", () => tap("Cancel")],
  ["Escape", () => fireEvent.keyDown(dialog(), { key: "Escape" })],
])("%s changes nothing and drops the text", async (_, close) => {
  await load({ ...rows([soup]), tip: "18", tipType: "percentage" });
  const before = stored();
  await read("SECRET 4111");
  change("Item 1 name", "Edited");
  close();
  await waitFor(() => expect(dialog()).toBeNull());
  await settle();
  expect(stored()).toBe(before);
  expect(summary()).toEqual([["Soup", 1, 5]]);
  await waitFor(() =>
    expect(document.activeElement).toBe(button("Paste receipt"))
  );
  await open();
  expect(textBox().value).toBe("");
});

test("never saves, logs or sends the text", async () => {
  const logs = ["log", "info", "warn", "error", "debug"].map((name) =>
    jest.spyOn(console, name)
  );
  const write = jest.spyOn(Storage.prototype, "setItem");
  window.fetch = jest.fn();
  await load();
  await read("SECRET-TEXT Burger 12.00");
  await add();
  const sent = JSON.stringify([
    write.mock.calls,
    logs.map((spy) => spy.mock.calls.map(String)),
    window.fetch.mock.calls,
  ]);
  expect(sent).not.toContain("SECRET-TEXT");
  expect(window.fetch).not.toHaveBeenCalled();
  delete window.fetch;
});

const kept = {
  ...rows([soup]),
  taxPercentage: "10",
  taxState: "CA",
  tip: "20",
  tipType: "percentage",
  discountPercentage: "50",
};

test("says what will be replaced, and can keep the old ones", async () => {
  parseReceipt.mockReturnValue(found({ discount: 2, total: 25.98 }));
  await load(kept);
  await read();
  screen.getByText("Replaces your bill's tax (10%).");
  screen.getByText("Replaces your bill's tip (20%).");
  screen.getByText("Replaces your bill's discount (50%).");
  fireEvent.click(box("Keep my bill's tax"));
  fireEvent.click(box("Keep my bill's tip"));
  fireEvent.click(box("Keep my bill's discount"));
  screen.getByText(/Your bill's tax \(10%\) stays/);
  expect(check()).toBe("Matches the receipt's total: $25.98");
  // 27.00 of items, half off, 10% tax, 20% tip
  screen.getByText("$20.25");
  await add();
  expect(total()).toBe("Total$20.25");
  expect(summary()).toHaveLength(3);
  expect(saved("taxType")).toBe("percentage");
  expect(saved("tip")).toBe("20");
  expect(saved("discountPercentage")).toBe("50");
});

test("replaces them when not kept, with the discount as a line", async () => {
  parseReceipt.mockReturnValue(found({ discount: 2, total: 25.98 }));
  await load(kept);
  await read();
  screen.getByText(/The discount goes in as its own line/);
  await add();
  expect(summary().slice(-1)).toEqual([["Discount", 1, -2]]);
  expect(saved("discountPercentage")).toBe("0");
  expect(total()).toBe("Total$30.98"); // 25.98 and the soup
});

test("uses the discount percent on an empty bill when exact", async () => {
  parseReceipt.mockReturnValue(found({ discount: 2.2, total: 25.78 }));
  await load();
  await read();
  expect(screen.queryByText(/its own line/)).toBeNull();
  await add();
  expect(saved("discountPercentage")).toBe("10");
  expect(summary()).toHaveLength(2);
  expect(total()).toBe("Total$25.78");
});

test("shows a state's estimate still applying to a receipt without tax", async () => {
  parseReceipt.mockReturnValue(found({ tax: null, tip: null, total: 22 }));
  await load({ taxState: "CA", taxPercentage: "10" });
  await read();
  expect(check()).toBe("Matches the receipt's total: $22.00");
  screen.getByText("$24.20");
  await add();
  expect(total()).toBe("Total$24.20");
});

test("saves once loaded, under StrictMode, and survives a reload", async () => {
  const view = await load(rows([soup]), StrictMode);
  await read();
  await add();
  expect(summary()).toHaveLength(3);
  view.unmount();
  await load({}, StrictMode);
  expect(total()).toBe("Total$32.98");
});

test("takes 30 lines", async () => {
  const items = Array.from({ length: 30 }, (_, i) => ({
    name: `Dish ${i + 1}`,
    qty: 1,
    total: 2,
  }));
  parseReceipt.mockReturnValue(
    found({ items, tax: null, tip: null, subtotal: 60, total: 60 })
  );
  await load();
  await read();
  expect(within(dialog()).getAllByRole("listitem")).toHaveLength(30);
  await add();
  expect(summary()).toHaveLength(30);
  expect(total()).toBe("Total$60.00");
});

test("Next item and Return still work after adding", async () => {
  await load();
  await read();
  await add();
  fireEvent.click(document.querySelector(".add-item"));
  await settle();
  const input = () => document.querySelector(".ag-cell-inline-editing input");
  fireEvent.input(input(), { target: { value: "Gum" } });
  fireEvent.keyDown(input(), { key: "Enter" });
  await settle();
  fireEvent.input(input(), { target: { value: "1" } });
  fireEvent.keyDown(input(), { key: "Enter" });
  await settle();
  expect(summary().slice(2)).toEqual([
    ["Gum", 1, 1],
    ["", 1, 0],
  ]);
});

test("fits the sheet above a phone's keyboard", async () => {
  const listeners = {};
  window.visualViewport = {
    height: window.innerHeight,
    offsetTop: 0,
    scale: 1,
    addEventListener: (type, call) => (listeners[type] = call),
    removeEventListener: () => {},
  };
  await load();
  await open();
  const root = document.querySelector(".receipt-dialog");
  expect(root.classList.contains("has-keyboard")).toBe(false);
  window.visualViewport.height = 300;
  window.visualViewport.offsetTop = 40;
  act(() => listeners.resize());
  expect([root.style.top, root.style.height]).toEqual(["40px", "300px"]);
  expect(root.classList.contains("has-keyboard")).toBe(true);
});

test("shows fees with their names, editable and removable", async () => {
  parseReceipt.mockReturnValue(
    found({
      fees: [
        { name: "Admin Fee (3.00%)", amount: 0.66 },
        { name: "Delivery Fee", amount: 2 },
      ],
      total: 30.64,
    })
  );
  await load();
  await read();
  expect(box("Fees").value).toBe("2.66");
  screen.getByText("Admin Fee (3.00%), Delivery Fee");
  expect(check()).toBe("Matches the receipt's total: $30.64");
  change("Fees", "1");
  expect(check()).toMatch(/\$28\.98.*\$1\.66 less.*counting tax, fees, tip/);
  tap("Remove fees");
  expect(check()).toMatch(/\$27\.98/);
  tap("+ Add fee");
  expect(document.activeElement).toBe(box("Fees"));
  change("Fees", "2.66");
  await add();
  expect(saved("fees")).toBe("2.66");
  expect(total()).toBe("Total$30.64");
});

test("says the bill's fees will be replaced, and can keep them", async () => {
  parseReceipt.mockReturnValue(
    found({ fees: [{ name: "Fee", amount: 2 }], total: 29.98 })
  );
  await load({ fees: "5" });
  await read();
  screen.getByText("Replaces your bill's fees ($5.00).");
  fireEvent.click(box("Keep my bill's fees"));
  screen.getByText("Your bill's fees ($5.00) stay. These aren't added.");
  screen.getByText("$32.98");
  await add();
  expect(saved("fees")).toBe("5");
  expect(total()).toBe("Total$32.98");
});
