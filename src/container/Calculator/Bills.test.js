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
import { loadBills } from "../../utils/savedBills";

jest.mock("../../utils/loadPdfMake", () => ({
  loadPdfMake: () => new Promise(() => {}),
}));

beforeEach(() => window.localStorage.clear());
afterEach(() => {
  jest.restoreAllMocks();
  delete navigator.share;
  delete navigator.clipboard;
  delete window.matchMedia;
});

const settle = () =>
  act(() => new Promise((resolve) => setTimeout(resolve, 50)));
const load = async (values = {}, wrapper) => {
  Object.entries(values).forEach(([key, value]) =>
    window.localStorage.setItem(key, value)
  );
  const view = render(<Calculator />, { wrapper });
  await settle();
  return view;
};
const soup = { id: "1", qty: 1, name: "Soup", price: 12 };
const old = {
  billName: "Lunch",
  rowData: JSON.stringify([soup]),
  contributors: "Alex, Bo",
  tip: "3",
};

const button = (name) => screen.getByRole("button", { name });
const tap = async (name) => {
  fireEvent.click(button(name));
  await settle();
};
const total = () => document.querySelector(".grand-total").textContent;
const name = () => screen.getByLabelText("Bill name");
const rename = (value) => fireEvent.change(name(), { target: { value } });
const titles = () => loadBills().map((entry) => entry.bill.billName);
const listed = () =>
  Array.from(document.querySelectorAll(".bill-title"), (e) => e.textContent);
const openRow = async (title) => {
  fireEvent.click(screen.getByText(title, { selector: ".bill-title" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await settle();
};
const gridNames = () =>
  Array.from(
    document.querySelectorAll('.items-grid .ag-row [col-id="name"]'),
    (cell) => cell.textContent
  );
const close = async () => {
  fireEvent.click(button("Close"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
};

test.each([undefined, StrictMode])(
  "brings an old bill in once, and reloads without a second (%p)",
  async (wrapper) => {
    const first = await load(old, wrapper);
    expect(total()).toBe("Total$15.00");
    expect(titles()).toEqual(["Lunch"]);
    const [entry] = loadBills();
    expect(window.localStorage.getItem("currentBillId")).toBe(entry.id);
    first.unmount();
    await load({}, wrapper);
    expect(total()).toBe("Total$15.00");
    expect(loadBills()).toEqual([entry]);
  }
);

test("never saves a blank bill", async () => {
  const view = await load();
  view.unmount();
  await load();
  await tap("Bills");
  screen.getByText(/No saved bills yet/);
  await tap("+ New bill");
  expect(loadBills()).toEqual([]);
});

test("starts, opens and switches bills without mixing them", async () => {
  await load({ ...old, showItemCosts: "true" });
  const [lunch] = loadBills();
  await tap("Bills");
  expect(listed()).toEqual(["Lunch"]);
  screen.getByText("Open now");
  await tap("+ New bill");
  expect(name().value).toBe("");
  expect(total()).toBe("Total$0.00");
  await waitFor(() => expect(gridNames()).toEqual([])); // they fade out
  rename("Dinner");
  await tap("+ Add item");

  // With a cell still open
  const input = document.querySelector(".ag-cell-inline-editing input");
  fireEvent.change(input, { target: { value: "Pasta" } });
  fireEvent.input(input, { target: { value: "Pasta" } });
  await tap("Bills");
  expect(listed()).toEqual(["Dinner", "Lunch"]);
  await openRow("Lunch");
  expect(name().value).toBe("Lunch");
  expect(total()).toBe("Total$15.00");
  await waitFor(() => expect(gridNames()).toEqual(["Soup"]));
  const dinner = loadBills().find((e) => e.bill.billName === "Dinner");
  expect(dinner.bill.rowData.map((r) => r.name)).toEqual(["Pasta"]);
  // Opening and looking changes nothing
  expect(loadBills().find((e) => e.id === lunch.id)).toEqual(lunch);
  expect(window.localStorage.getItem("showItemCosts")).toBe("true");

  await tap("Bills");
  await openRow("Dinner");
  await waitFor(() => expect(gridNames()).toEqual(["Pasta"]));
  expect(loadBills()).toHaveLength(2);
});

test("copies a bill, and deletes another and the open one", async () => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  await load(old);
  await tap("Bills");
  await tap("Copy Lunch");
  expect(listed()).toEqual(["Lunch copy", "Lunch"]);
  await tap("Delete Lunch copy");
  expect(confirm).toHaveBeenLastCalledWith(
    'Delete "Lunch copy"? This can\'t be undone.'
  );
  expect(listed()).toHaveLength(2);
  confirm.mockReturnValue(true);
  await tap("Delete Lunch copy");
  expect(listed()).toEqual(["Lunch"]);
  expect(total()).toBe("Total$15.00");
  await tap("Delete Lunch");
  expect(listed()).toEqual([]);
  await close();
  expect(total()).toBe("Total$0.00");
  expect(name().value).toBe("");
  expect(loadBills()).toEqual([]);
});

test("Clear all deletes only the open bill", async () => {
  jest.spyOn(window, "confirm").mockReturnValue(true);
  const view = await load(old);
  await tap("Bills");
  await tap("Copy Lunch");
  await close();
  const before = window.localStorage.getItem("currentBillId");
  await tap("Clear all");
  expect(window.confirm).toHaveBeenCalledWith(
    expect.stringMatching(/other saved bills stay/)
  );
  expect(titles()).toEqual(["Lunch copy"]);
  expect(window.localStorage.getItem("currentBillId")).not.toBe(before);
  view.unmount();
  await load();
  expect(total()).toBe("Total$0.00");
  expect(titles()).toEqual(["Lunch copy"]);
});

test("forgets a bill once it's emptied", async () => {
  const view = await load({ billName: "Temp" });
  expect(titles()).toEqual(["Temp"]);
  rename("");
  expect(titles()).toEqual([]);
  view.unmount();
  await load();
  expect(name().value).toBe("");
});

const failListSaves = () => {
  const set = Storage.prototype.setItem;
  return jest
    .spyOn(Storage.prototype, "setItem")
    .mockImplementation(function (key, value) {
      if (key === "savedBills") throw new Error("full");
      return set.call(this, key, value);
    });
};

test("says once when saving fails, and keeps the latest edits", async () => {
  const view = await load(old);
  const full = failListSaves();
  const warning = () => screen.queryAllByText(/can't be saved on this device/);
  rename("Lunch 2");
  rename("Lunch 3");
  expect(warning()).toHaveLength(1);
  view.unmount();
  await load();
  expect(name().value).toBe("Lunch 3");
  full.mockRestore();
  rename("Lunch 4");
  expect(warning()).toHaveLength(0);
  expect(titles()).toEqual(["Lunch 4"]);
});

test("says so in the list when a copy can't be saved", async () => {
  await load(old);
  await tap("Bills");
  failListSaves();
  await tap("Copy Lunch");
  expect(screen.getByRole("alert").textContent).toMatch(/can't be saved/);
  expect(listed()).toEqual(["Lunch"]);
});

const question =
  "This bill isn't saved on this device. Leave it anyway? You'll lose it.";

// Two bills saved, "Lunch" open, and then no room to save its new name
const unsaved = async () => {
  await load(old);
  await tap("Bills");
  await tap("Copy Lunch");
  await close();
  const full = failListSaves();
  rename("Changed");
  await tap("Bills");
  return full;
};

const tapRow = async (title) => {
  fireEvent.click(screen.getByText(title, { selector: ".bill-title" }));
  await settle();
};

test.each([
  ["a new bill", () => tap("+ New bill")],
  ["another bill", () => tapRow("Lunch copy")],
])("asks before %s replaces an unsaved one", async (_, leave) => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  await unsaved();
  const id = window.localStorage.getItem("currentBillId");
  await leave();
  expect(confirm).toHaveBeenCalledWith(question);
  screen.getByRole("dialog");
  expect(window.localStorage.getItem("currentBillId")).toBe(id);
  confirm.mockReturnValue(true);
  await leave();
  expect(window.localStorage.getItem("currentBillId")).not.toBe(id);
});

test("doesn't ask when the open bill is tapped", async () => {
  const confirm = jest.spyOn(window, "confirm");
  await unsaved();
  await openRow("Lunch");
  expect(confirm).not.toHaveBeenCalled();
  expect(name().value).toBe("Changed");
});

test("doesn't ask once there's room again", async () => {
  const confirm = jest.spyOn(window, "confirm");
  const full = await unsaved();
  full.mockRestore();
  await tap("+ New bill");
  expect(confirm).not.toHaveBeenCalled();
  expect(titles().sort()).toEqual(["Changed", "Lunch copy"]);
});

test("doesn't ask after only a copy failed", async () => {
  const confirm = jest.spyOn(window, "confirm");
  await load(old);
  await tap("Bills");
  failListSaves();
  await tap("Copy Lunch");
  screen.getByRole("alert");
  await tap("+ New bill");
  expect(confirm).not.toHaveBeenCalled();
  expect(name().value).toBe("");
});

test("doesn't ask about a blank bill", async () => {
  const confirm = jest.spyOn(window, "confirm");
  await load();
  failListSaves();
  await tap("Bills");
  await tap("+ New bill");
  expect(confirm).not.toHaveBeenCalled();
});

test("doesn't let part-written keys replace a saved bill", async () => {
  const view = await load(old);
  const set = Storage.prototype.setItem;
  const full = jest
    .spyOn(Storage.prototype, "setItem")
    .mockImplementation(function (key, value) {
      if (key === "rowData" || key === "savedBills") throw new Error("full");
      return set.call(this, key, value);
    });
  await tap("Bills");
  await tap("+ New bill");
  rename("New one");
  view.unmount();
  full.mockRestore();
  window.localStorage.setItem(
    "currentBillId",
    loadBills()[0].id // as if switching back had also failed part way
  );
  await load();
  expect(name().value).toBe("Lunch");
  expect(titles()).toEqual(["Lunch"]);
});

test("keeps both when something else wrote the keys", async () => {
  const view = await load(old);
  view.unmount();
  await load({ billName: "From an old tab" });
  expect(titles().sort()).toEqual(["From an old tab", "Lunch"]);
});

test("hides Text the split with nothing to split", async () => {
  await load({ rowData: JSON.stringify([soup]) });
  expect(screen.queryByRole("button", { name: "Text the split" })).toBeNull();
});

test("copies the split, for an even split without names too", async () => {
  const writeText = jest.fn(() => Promise.resolve());
  navigator.clipboard = { writeText };
  await load({ rowData: JSON.stringify([soup]), splitDivisor: "3" });
  await tap("Text the split");
  expect(writeText).toHaveBeenCalledWith(
    expect.stringContaining("Split 3 ways: $4.00 each")
  );
  button("Copied");
});

const touch = () => {
  window.matchMedia = (query) => ({
    matches: query === "(pointer: coarse)",
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
  });
};

test("shares on a phone, and does nothing when closed", async () => {
  touch();
  navigator.clipboard = { writeText: jest.fn() };
  navigator.share = jest.fn(() =>
    Promise.reject(Object.assign(new Error(), { name: "AbortError" }))
  );
  await load(old);
  await tap("Text the split");
  expect(navigator.share).toHaveBeenCalledWith({
    text: expect.stringContaining("Lunch: $15.00\nAlex $7.50"),
  });
  expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
});

test("shows the text when sharing and copying both fail", async () => {
  touch();
  navigator.share = jest.fn(() => Promise.reject(new Error("no")));
  navigator.clipboard = { writeText: () => Promise.reject(new Error("no")) };
  await load(old);
  await tap("Text the split");
  const owes = screen.getByRole("region", { name: "Who owes what" });
  expect(within(owes).getByLabelText("The split as text").value).toMatch(
    /^Lunch: \$15\.00/
  );
});
