import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import Calculator from "./Calculator";
import { loadPdfMake } from "../../utils/loadPdfMake";

jest.mock("../../utils/loadPdfMake", () => ({ loadPdfMake: jest.fn() }));

beforeEach(() => {
  window.localStorage.clear();
  loadPdfMake.mockResolvedValue({ createPdf: () => ({ download: () => {} }) });
});
afterEach(() => {
  delete window.visualViewport;
  jest.restoreAllMocks();
});

const settle = (wait = 50) =>
  act(() => new Promise((resolve) => setTimeout(resolve, wait)));
const load = async (rows = []) => {
  window.localStorage.setItem("rowData", JSON.stringify(rows));
  render(<Calculator />);
  await settle();
};

const saved = () => JSON.parse(window.localStorage.getItem("rowData"));
const summary = () => saved().map((r) => [r.name ?? "", r.price, r.qty]);
const input = () => document.querySelector(".ag-cell-inline-editing input");
// Which cell is open, as "row:column"
const open = () => {
  const cell = input()?.closest(".ag-cell");
  if (!cell) return null;
  const row = cell.closest(".ag-row").getAttribute("row-index");
  return `${row}:${cell.getAttribute("col-id")}`;
};
const cellAt = (row, col) =>
  document.querySelector(`.ag-row[row-index="${row}"] [col-id="${col}"]`);
const addButton = () => document.querySelector(".add-item");

const press = async (key, options = {}) => {
  fireEvent.keyDown(input(), { key, ...options });
  await settle();
};
// A tap, as a browser reports it
const tap = async (element) => {
  fireEvent.pointerDown(element);
  fireEvent.mouseDown(element);
  fireEvent.pointerUp(element);
  fireEvent.mouseUp(element);
  fireEvent.click(element);
  await settle();
};
const type = (value) => fireEvent.input(input(), { target: { value } });
const button = (name) => screen.getByRole("button", { name });
const openByHand = async (row, col) => {
  await tap(cellAt(row, col));
  expect(open()).toBe(`${row}:${col}`);
};
// Focus moving elsewhere without a tap, as when the keyboard closes
const leave = async () => {
  act(() => screen.getByLabelText("Bill name").focus());
  await settle();
};

const rows = [
  { id: "1", qty: 1, name: "Pizza", price: 20 },
  { id: "2", qty: 1, name: "Tea", price: 4 },
];
const blank = { id: "z", qty: 1, price: 0 };

// One item, then a blank row added by Next item with its name open
const addBlankAfterOne = async (first) => {
  await load();
  await first?.();
  await tap(addButton());
  type("Pizza");
  await press("Enter");
  type("12");
  await tap(addButton());
  expect(saved()).toHaveLength(2);
  expect(open()).toBe("1:name");
};

test("enters items with one Add item tap, Return and Next item", async () => {
  await load();
  await tap(addButton());
  for (const [i, name] of ["Pizza", "Tea", "Cake"].entries()) {
    expect(open()).toBe(`${i}:name`);
    expect(document.activeElement).toBe(input());
    type(name);
    fireEvent.keyDown(input(), { key: "Enter" });
    // Already there, within the key event
    expect(open()).toBe(`${i}:price`);
    expect(document.activeElement).toBe(input());
    expect([input().selectionStart, input().selectionEnd]).toEqual([0, 1]);
    await settle();
    type(i === 1 ? "12,5" : "10");
    if (i === 0) await tap(addButton());
    if (i === 1) await press("Enter");
  }
  await press("Enter");
  await press("Escape");
  await settle();
  expect(summary()).toEqual([
    ["Pizza", 10, 1],
    ["Tea", 12.5, 1],
    ["Cake", 10, 1],
  ]);
  expect(new Set(saved().map((r) => r.id)).size).toBe(3);
  expect(document.querySelector(".grand-total").textContent).toBe(
    "Total$32.50"
  );
});

test("sets up the name keyboard", async () => {
  await load();
  await tap(addButton());
  expect(input().getAttribute("enterkeyhint")).toBe("next");
  expect(input().getAttribute("autocapitalize")).toBe("words");
  expect(input().getAttribute("autocomplete")).toBe("off");
  expect(input().hasAttribute("autocorrect")).toBe(false);
});

test("ignores Return while a word is being composed", async () => {
  await load(rows);
  await openByHand(0, "name");
  await press("Enter", { isComposing: true });
  await press("Enter", { keyCode: 229 });
  expect(open()).toBe("0:name");
});

test("offers Next item only while the last price is open", async () => {
  await load(rows);
  const label = () => [addButton().textContent, addButton().className];
  const plain = ["+ Add item", expect.not.stringContaining("is-next")];
  const next = ["Next item", expect.stringContaining("is-next")];
  expect(label()).toEqual(plain);
  await openByHand(0, "price");
  expect(label()).toEqual(plain);
  await openByHand(1, "name");
  expect(label()).toEqual(plain);
  await openByHand(1, "price");
  expect(label()).toEqual(next);

  // The press leaves the cell open, and the tap saves it
  type("5");
  const mouseDown = createEvent.mouseDown(addButton());
  fireEvent(addButton(), mouseDown);
  expect(mouseDown.defaultPrevented).toBe(true);
  await tap(addButton());
  expect(open()).toBe("2:name");
  expect(saved()[1].price).toBe(5);
  expect(label()).toEqual(plain);
});

test("Return in another row's price only closes; in Qty opens the name", async () => {
  await load(rows);
  await openByHand(0, "price");
  type("30");
  await press("Enter");
  expect(open()).toBeNull();
  expect(saved()).toHaveLength(2);
  expect(saved()[0].price).toBe(30);

  await openByHand(0, "qty");
  type("3");
  await press("Enter");
  expect(open()).toBe("0:name");
  expect(saved()[0].qty).toBe(3);
});

test.each(["Next item", "Add item", "Return"])(
  "%s reopens an untouched last row instead of adding another",
  async (how) => {
    await load([...rows, blank]);
    await openByHand(2, how === "Add item" ? "qty" : "price");
    if (how === "Return") await press("Enter");
    else await tap(addButton());
    expect(open()).toBe("2:name");
    expect(saved()).toHaveLength(3);
  }
);

test("Add item twice makes one row, which is kept", async () => {
  await load(rows);
  await tap(addButton());
  await tap(addButton());
  expect(saved()).toHaveLength(3);
  await tap(document.body);
  await leave();
  expect(saved()).toHaveLength(3);
});

test.each([
  ["Select", () => button("Select")],
  ["Export PDF", () => button("Export PDF")],
  ["a person's pill", () => button("Pizza: Alex")],
  ["a tip button", () => button(/^15%/)],
  ["another row's cell", () => cellAt(0, "price")],
  ["the page", () => document.body],
])("removes an untouched Next row on tapping %s", async (_, target) => {
  window.localStorage.setItem(
    "people",
    JSON.stringify([
      { id: "a", name: "Alex" },
      { id: "b", name: "Bo" },
    ])
  );
  window.localStorage.setItem("splitMode", "item");
  await addBlankAfterOne(async () => {
    fireEvent.click(button("Tax, tip and discount"));
    await settle();
  });
  const element = target();
  // Still there while the finger is down, so nothing moves under it
  fireEvent.pointerDown(element);
  fireEvent.mouseDown(element);
  act(() => element.focus?.());
  await settle();
  expect(saved()).toHaveLength(2);
  fireEvent.pointerUp(element);
  fireEvent.mouseUp(element);
  fireEvent.click(element);
  // jsdom leaves focus where it was on a tap on the page
  if (element === document.body) await leave();
  await settle();
  expect(summary()).toEqual([["Pizza", 12, 1]]);
});

test("removes the untouched row when the keyboard closes or on Escape", async () => {
  await addBlankAfterOne();
  await leave();
  expect(saved()).toHaveLength(1);

  await openByHand(0, "price");
  await press("Enter");
  expect(open()).toBe("1:name");
  await press("Escape");
  expect(saved()).toHaveLength(1);
});

test("keeps the row while moving between its boxes", async () => {
  await addBlankAfterOne();
  await press("Enter");
  expect(open()).toBe("1:price");
  await press("Tab", { shiftKey: true });
  expect(open()).toBe("1:name");
  await tap(cellAt(1, "qty"));
  await openByHand(1, "qty");
  expect(saved()).toHaveLength(2);
});

test("keeps a Next row once something is in it", async () => {
  await addBlankAfterOne();
  type("Tea");
  await press("Enter");
  await leave();
  expect(summary()).toEqual([
    ["Pizza", 12, 1],
    ["Tea", 0, 1],
  ]);
  // Emptied again, it stays
  await openByHand(1, "name");
  type("");
  await press("Enter");
  await leave();
  expect(saved()).toHaveLength(2);
});

test("never removes a blank row that was there on loading", async () => {
  await load([...rows, blank]);
  await openByHand(2, "name");
  await leave();
  await tap(button("Select"));
  expect(saved()).toHaveLength(3);
});

test("scrolls the open row and button above a keyboard", async () => {
  const listeners = new Set();
  window.visualViewport = {
    offsetTop: 0,
    height: 800,
    addEventListener: (_, listener) => listeners.add(listener),
    removeEventListener: (_, listener) => listeners.delete(listener),
  };
  jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function () {
      if (this.matches(".ag-row")) return { top: 400, bottom: 452 };
      if (this.matches(".add-item")) return { top: 460, bottom: 508 };
      return { top: 744, bottom: 800 };
    }
  );
  window.scrollBy = jest.fn();
  await load(rows);
  await openByHand(1, "price");
  expect(window.scrollBy).not.toHaveBeenCalled();
  expect(listeners.size).toBe(1);

  window.visualViewport.height = 450;
  listeners.forEach((listener) => listener());
  await settle();
  expect(window.scrollBy).toHaveBeenCalledWith({
    top: 66,
    behavior: "smooth",
  });

  window.matchMedia = () => ({ matches: true });
  listeners.forEach((listener) => listener());
  await settle();
  expect(window.scrollBy).toHaveBeenLastCalledWith({
    top: 66,
    behavior: "auto",
  });
  delete window.matchMedia;

  await press("Escape");
  expect(listeners.size).toBe(0);
});

test.each([
  ["qty", "1"],
  ["name", "Pizza"],
  ["price", "20"],
])("one click opens %s, and clicks inside leave it be", async (col, value) => {
  await load(rows);
  fireEvent.click(cellAt(0, col));
  await settle();
  const box = input();
  expect(open()).toBe(`0:${col}`);
  expect(document.activeElement).toBe(box);
  expect(box.value).toBe(value);

  await tap(box);
  fireEvent.doubleClick(box);
  await settle();
  expect(input()).toBe(box);
  expect(document.activeElement).toBe(box);
});

test.each(["qty", "name", "price"])(
  "Backspace and Delete don't erase a closed %s cell",
  async (col) => {
    await load(rows);
    await openByHand(0, col);
    await press("Escape");
    expect(open()).toBeNull();
    for (const key of ["Backspace", "Delete"]) {
      fireEvent.keyDown(cellAt(0, col), { key });
      await settle();
      expect(open()).toBeNull();
    }
    await leave();
    expect(saved()).toEqual(rows);

    // Inside the box they are the browser's, as normal
    await openByHand(0, col);
    for (const key of ["Backspace", "Delete"]) {
      const event = createEvent.keyDown(input(), { key });
      fireEvent(input(), event);
      expect(event.defaultPrevented).toBe(false);
    }
    expect(open()).toBe(`0:${col}`);
  }
);

test("typing on a closed cell still starts an edit", async () => {
  await load(rows);
  await openByHand(0, "name");
  await press("Escape");
  fireEvent.keyDown(cellAt(0, "name"), { key: "S" });
  await settle();
  expect(open()).toBe("0:name");
  expect(input().value).toBe("S");
});

test("one click moves from an open cell to another, saving the first", async () => {
  await load(rows);
  await openByHand(0, "name");
  type("Soup");
  await tap(cellAt(1, "price"));
  expect(open()).toBe("1:price");
  expect(document.querySelectorAll(".ag-cell-inline-editing")).toHaveLength(1);
  expect(saved()[0].name).toBe("Soup");
});

test("ticking rows in Select mode doesn't open a box", async () => {
  await load(rows);
  await tap(button("Select"));
  const boxes = await screen.findAllByRole("checkbox", { name: /row/i });
  await tap(boxes[0]);
  await tap(cellAt(1, "select"));
  expect(open()).toBeNull();
  expect(button("Delete 2")).toBeTruthy();
});

test("shows prices with cents, and opens a box with the value as typed", async () => {
  await load([
    { id: "1", qty: 1, name: "Pizza", price: 14.5 },
    { id: "2", qty: 1, name: "Water" },
  ]);
  expect(cellAt(0, "price").textContent).toBe("14.50");
  expect(cellAt(1, "price").textContent).toBe("");

  await openByHand(0, "price");
  expect(input().value).toBe("14.5");
  await press("Enter");
  expect(saved()[0].price).toBe(14.5);
  expect(cellAt(0, "price").textContent).toBe("14.50");

  await openByHand(0, "price");
  type("9");
  await leave();
  expect(saved()[0].price).toBe(9);
  expect(cellAt(0, "price").textContent).toBe("9.00");
});
