import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import Calculator from "./Calculator";
import * as calculatorUtils from "../../utils/calculatorUtils";

jest.mock("../../utils/loadPdfMake", () => ({
  loadPdfMake: jest.fn(() => Promise.resolve()),
}));

beforeEach(() => window.localStorage.clear());
afterEach(() => jest.restoreAllMocks());

const settle = (wait = 50) =>
  act(() => new Promise((resolve) => setTimeout(resolve, wait)));
const load = async (rows = [], pastNames) => {
  window.localStorage.setItem("rowData", JSON.stringify(rows));
  if (pastNames !== undefined) {
    window.localStorage.setItem("pastNames", pastNames);
  }
  const view = render(<Calculator />);
  await settle();
  return view;
};

const past = (...names) =>
  JSON.stringify(
    names.map((name) => ({ name, count: 1, lastUsed: 0, rowIds: [] }))
  );
const saved = () => JSON.parse(window.localStorage.getItem("rowData"));
const pastNames = () =>
  JSON.parse(window.localStorage.getItem("pastNames") ?? "[]").map(
    (entry) => entry.name
  );
const input = () => document.querySelector(".ag-cell-inline-editing input");
const open = () => {
  const cell = input()?.closest(".ag-cell");
  if (!cell) return null;
  const row = cell.closest(".ag-row").getAttribute("row-index");
  return `${row}:${cell.getAttribute("col-id")}`;
};
const cellAt = (row, col) =>
  document.querySelector(`.ag-row[row-index="${row}"] [col-id="${col}"]`);
const addButton = () => document.querySelector(".add-item");
const slot = () => document.querySelector(".add-slot");
const group = () => screen.queryByRole("group", { name: "Suggested names" });
const pills = () =>
  Array.from(group()?.querySelectorAll("button") ?? []).map(
    (pill) => pill.textContent
  );
const pill = (name) => screen.getByRole("button", { name });

// A tap, as a browser reports it. detail tells it from a key press.
const tap = async (element) => {
  fireEvent.pointerDown(element);
  fireEvent.mouseDown(element);
  fireEvent.pointerUp(element);
  fireEvent.mouseUp(element);
  fireEvent.click(element, { detail: 1 });
  await settle();
};
const type = async (value) => {
  fireEvent.input(input(), { target: { value } });
  await settle(0);
};
const press = async (key) => {
  fireEvent.keyDown(input(), { key });
  await settle();
};
const openByHand = async (row, col) => {
  await tap(cellAt(row, col));
  expect(open()).toBe(`${row}:${col}`);
};
const addItem = async () => {
  await tap(addButton());
  expect(input()).toBeTruthy();
};

const rows = [
  { id: "1", qty: 1, name: "Pizza", price: 20 },
  { id: "2", qty: 1, name: "Tea", price: 4 },
];

describe("1. when suggestions show", () => {
  it("needs 2 typed characters in the last row's name", async () => {
    await load();
    await addItem();
    expect(group()).toBeNull();
    for (const text of ["", "b", " b  ", "   "]) {
      await type(text);
      expect(group()).toBeNull();
    }
    await type("bu");
    expect(pills()).toHaveLength(3);
    expect(pills()[0]).toBe("Burger");
    await type("b");
    expect(group()).toBeNull();
  });

  it("shows nothing on focus alone, or for another row or box", async () => {
    await load(rows);
    await openByHand(1, "name");
    expect(group()).toBeNull();
    await openByHand(0, "name");
    await type("bur");
    expect(group()).toBeNull();
    await openByHand(1, "price");
    await type("12");
    expect(group()).toBeNull();
    await openByHand(1, "name");
    await type("bur");
    expect(group()).toBeTruthy();
    // Closed and opened again, it waits for typing
    await press("Escape");
    expect(group()).toBeNull();
    await openByHand(1, "name");
    expect(group()).toBeNull();
  });

  it("goes when the box loses focus", async () => {
    await load();
    await addItem();
    await type("bur");
    act(() => screen.getByLabelText("Bill name").focus());
    await settle();
    expect(group()).toBeNull();
  });

  it("doesn't render the page again on a key", async () => {
    await load();
    await addItem();
    const totals = jest.spyOn(calculatorUtils, "calculateBill");
    await type("bu");
    await type("bur");
    expect(group()).toBeTruthy();
    expect(totals).not.toHaveBeenCalled();
  });
});

describe("2. the pills take the button's place", () => {
  it("keeps the button, hidden, in the same box", async () => {
    await load();
    await addItem();
    const button = addButton();
    await type("bur");
    expect(slot().className).toContain("has-names");
    expect(addButton()).toBe(button);
    expect(group().parentElement).toBe(slot());
    await type("zzqx");
    expect(group()).toBeNull();
    expect(slot().className).not.toContain("has-names");
    expect(button.textContent).toBe("+ Add item");
  });

  it("hides the pills that would wrap to a second line", async () => {
    jest
      .spyOn(HTMLElement.prototype, "offsetTop", "get")
      .mockImplementation(function () {
        return this.textContent === "Bulgogi bowl" ? 0 : 54;
      });
    await load([], past("Bulgogi bowl"));
    await addItem();
    await type("bu");
    const [first, ...others] = group().querySelectorAll("button");
    expect(first.textContent).toBe("Bulgogi bowl");
    expect(first.style.visibility).toBe("");
    others.forEach((other) => expect(other.style.visibility).toBe("hidden"));
  });
});

describe("3. tapping a pill", () => {
  it("names the row, saves it and opens the price, all in the tap", async () => {
    await load(rows);
    await addItem();
    await type("chick");
    const target = pill("Chicken wings");
    const mouseDown = createEvent.mouseDown(target);
    fireEvent(target, mouseDown);
    expect(mouseDown.defaultPrevented).toBe(true); // the box stays open
    fireEvent.click(target, { detail: 1 });
    // Already there, within the click, so a phone keeps its keyboard up
    expect(open()).toBe("2:price");
    expect(document.activeElement).toBe(input());
    expect([input().selectionStart, input().selectionEnd]).toEqual([0, 1]);
    expect(saved()[2].name).toBe("Chicken wings");
    await settle();
    expect(group()).toBeNull();
    expect(addButton().textContent).toBe("Next item");
    expect(pastNames()).toContain("Chicken wings");
    expect(pastNames()).not.toContain("chick");
  });

  it("works on a last row added by Next item", async () => {
    await load(rows);
    await openByHand(1, "price");
    await tap(addButton());
    await type("bur");
    await tap(pill("Burger"));
    act(() => screen.getByLabelText("Bill name").focus());
    await settle();
    expect(saved().map((row) => row.name)).toEqual(["Pizza", "Tea", "Burger"]);
  });

  it("follows the row if sorting moves it", async () => {
    await load(rows);
    await tap(document.querySelector('.ag-header-cell[col-id="name"]'));
    await openByHand(1, "name");
    await type("bur");
    await tap(pill("Burger"));
    expect(input().closest(".ag-row").textContent).toContain("Burger");
    expect(input().closest(".ag-cell").getAttribute("col-id")).toBe("price");
  });
});

describe("4. keys keep what was typed", () => {
  it("Return keeps the text, with pills showing", async () => {
    await load();
    await addItem();
    await type("bur");
    await press("Enter");
    expect(open()).toBe("0:price");
    expect(saved()[0].name).toBe("bur");
    expect(group()).toBeNull();
  });

  it("Tab goes to the price, and the pills aren't Tab stops", async () => {
    await load();
    await addItem();
    await type("bur");
    group()
      .querySelectorAll("button")
      .forEach((each) => expect(each.tabIndex).toBe(-1));
    await press("Tab");
    expect(open()).toBe("0:price");
    expect(saved()[0].name).toBe("bur");
  });

  it("Escape cancels", async () => {
    await load(rows);
    await openByHand(1, "name");
    await type("bur");
    await press("Escape");
    expect(saved()[1].name).toBe("Tea");
    expect(group()).toBeNull();
    expect(pastNames()).not.toContain("bur");
  });
});

test("5. doesn't offer what is typed, whatever the case or accents", async () => {
  await load([], past("Crème brûlée"));
  await addItem();
  await type("creme brulee");
  expect(group()).toBeNull();
  await type("BURGER");
  expect(pills()).not.toContain("Burger");
});

describe("6. a press never lands on what replaced its target", () => {
  // As on a phone: down on one thing, click on what is there at release
  const swapped = async (down, change, up) => {
    fireEvent.pointerDown(down);
    await change();
    fireEvent.mouseDown(up());
    fireEvent.pointerUp(down);
    fireEvent.mouseUp(up());
    fireEvent.click(up(), { detail: 1 });
    await settle();
  };

  it("Add item turned into a pill", async () => {
    await load();
    await addItem();
    fireEvent.pointerDown(addButton());
    await type("bur");
    fireEvent.click(pill("Burger"), { detail: 1 });
    await settle();
    expect(open()).toBe("0:name");
    expect(input().value).toBe("bur");
  });

  it("a pill turned into Add item", async () => {
    await load();
    await addItem();
    await type("bur");
    await swapped(pill("Burger"), () => type("b"), addButton);
    expect(saved()).toHaveLength(1);
    expect(open()).toBe("0:name");
    expect(saved()[0].name).toBeUndefined();
  });

  it("a pill turned into another pill", async () => {
    await load();
    await addItem();
    await type("bur");
    await swapped(
      pill("Burger"),
      () => type("piz"),
      () => pill("Pizza")
    );
    expect(open()).toBe("0:name");
    expect(input().value).toBe("piz");
  });

  it("still takes the next press, and a key press", async () => {
    await load();
    await addItem();
    await swapped(
      addButton(),
      () => type("bur"),
      () => pill("Burger")
    );
    fireEvent.pointerDown(document.body);
    fireEvent.click(pill("Burger"), { detail: 0 });
    await settle();
    expect(saved()[0].name).toBe("Burger");
  });
});

describe("a double tap on a pill", () => {
  const pick = async () => {
    await load(rows);
    await addItem();
    await type("bur");
    await tap(pill("Burger"));
    expect(open()).toBe("2:price");
  };

  it("doesn't press Next item, and leaves the price as it was", async () => {
    await pick();
    const box = input();
    const mouseDown = createEvent.mouseDown(addButton());
    fireEvent.pointerDown(addButton());
    fireEvent(addButton(), mouseDown);
    fireEvent.click(addButton(), { detail: 2 });
    await settle();
    expect(mouseDown.defaultPrevented).toBe(true);
    expect(saved()).toHaveLength(3);
    expect(input()).toBe(box);
    expect(document.activeElement).toBe(box);
    expect([box.selectionStart, box.selectionEnd]).toEqual([0, 1]);
  });

  it("takes a Next item tap after a moment", async () => {
    await pick();
    await settle(400);
    await tap(addButton());
    expect(saved()).toHaveLength(4);
    expect(open()).toBe("3:name");
  });

  it("takes the key press at once", async () => {
    await pick();
    fireEvent.click(addButton(), { detail: 0 });
    await settle();
    expect(open()).toBe("3:name");
  });

  it("makes no wait after Return", async () => {
    await load(rows);
    await addItem();
    await type("bur");
    await press("Enter");
    await tap(addButton());
    expect(open()).toBe("3:name");
  });
});

describe("7. past names", () => {
  it("come only from saved cells", async () => {
    await load();
    await addItem();
    await type("Gyoza so");
    expect(pastNames()).toEqual([]);
    await type("Gyoza soup");
    await press("Enter");
    expect(pastNames()).toEqual(["Gyoza soup"]);
  });

  it("are suggested first", async () => {
    await load([], past("Bulgogi bowl"));
    await addItem();
    await type("bu");
    expect(pills()[0]).toBe("Bulgogi bowl");
  });

  it("survive Clear all, the name still open included, and a reload", async () => {
    jest.spyOn(window, "confirm").mockReturnValue(true);
    const view = await load(rows);
    await addItem();
    await type("Zebra cake");
    fireEvent.click(pill("Clear all"));
    await settle();
    expect(saved()).toEqual([]);
    expect(pastNames().sort()).toEqual(["Pizza", "Tea", "Zebra cake"]);
    view.unmount();
    render(<Calculator />);
    await settle();
    await addItem();
    await type("zeb");
    expect(pills()).toEqual(["Zebra cake"]);
  });

  it.each(["oops", "{}", "[null, 5]"])("ignores broken storage: %s", async (bad) => {
    await load([], bad);
    await addItem();
    await type("bur");
    await tap(pill("Burger"));
    expect(pastNames()).toEqual(["Burger"]);
  });

  it("works when storage throws", async () => {
    for (const method of ["getItem", "setItem"]) {
      jest.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new Error("blocked");
      });
    }
    render(<Calculator />);
    await settle();
    await addItem();
    await type("bur");
    await tap(pill("Burger"));
    expect(open()).toBe("0:price");
    expect(cellAt(0, "name").textContent).toBe("Burger");
  });
});

test("8. Clear all says that names are kept", async () => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  await load(rows);
  await tap(pill("Clear all"));
  expect(confirm).toHaveBeenCalledWith(
    "Clear this bill? This can't be undone. Item names you've used are kept on this device for suggestions."
  );
  expect(saved()).toEqual(rows);
});

test("9. the pills are a labelled group of buttons, not announced", async () => {
  await load();
  await addItem();
  await type("bur");
  expect(pill("Burger").closest('[role="group"]')).toBe(group());
  expect(slot().closest("[aria-live]")).toBeNull();
  expect(slot().querySelector("[aria-live]")).toBeNull();
});
