import React, { StrictMode } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import Calculator from "./Calculator";
import { emptyBill } from "../../utils/calculatorUtils";
import { makeLink } from "../../utils/billLink";
import { loadBills } from "../../utils/savedBills";

jest.mock("../../utils/loadPdfMake", () => ({
  loadPdfMake: () => new Promise(() => {}),
}));

beforeEach(() => {
  window.localStorage.clear();
  window.history.replaceState(null, "", "/");
});
afterEach(() => {
  jest.restoreAllMocks();
  delete navigator.clipboard;
});

const settle = () =>
  act(() => new Promise((resolve) => setTimeout(resolve, 80)));
const load = async (values = {}, wrapper) => {
  Object.entries(values).forEach(([key, value]) =>
    window.localStorage.setItem(key, value)
  );
  const view = render(<Calculator />, { wrapper });
  await settle();
  return view;
};
const follow = async (hash) => {
  await act(async () => {
    window.location.hash = hash;
  });
  await settle();
};

const rows = [{ id: "1", qty: 1, name: "Pizza", price: 20 }];
const dinner = { ...emptyBill, billName: "Dinner", rowData: rows, tip: 4 };
const hashFor = (bill = dinner, id = "b-sender") =>
  makeLink(bill, id, "http://localhost/").slice("http://localhost/".length);
const mine = { billName: "Mine", rowData: JSON.stringify(rows) };

const button = (name) => screen.getByRole("button", { name });
const tap = async (name) => {
  fireEvent.click(button(name));
  await settle();
};
const name = () => screen.getByLabelText("Bill name");
const rename = (value) => fireEvent.change(name(), { target: { value } });
const total = () => document.querySelector(".grand-total").textContent;
const titles = () =>
  loadBills()
    .map((entry) => entry.bill.billName)
    .sort();
const note = () => document.querySelector(".notice p")?.textContent ?? null;
const COPY = "This is your copy. Changes here won't change the original.";
const BAD = "This link didn't work. Ask for a new one.";

test.each([undefined, StrictMode])(
  "opens once on a first visit, and leaves the address clean (%p)",
  async (wrapper) => {
    window.history.replaceState(null, "", "/" + hashFor());
    await load({}, wrapper);
    expect(name().value).toBe("Dinner");
    expect(total()).toBe("Total$24.00");
    expect(note()).toBe(COPY);
    expect(screen.getAllByRole("status").map((s) => s.textContent)).toContain(
      COPY
    );
    expect(window.location.hash).toBe("");
    expect(titles()).toEqual(["Dinner"]);
    expect(loadBills()[0].id).not.toBe("b-sender");
  }
);

test("keeps the open bill, and reopens the copy with its changes", async () => {
  const view = await load(mine);
  const own = loadBills()[0];
  await follow(hashFor());
  expect(titles()).toEqual(["Dinner", "Mine"]);
  expect(loadBills().find((e) => e.id === own.id)).toEqual(own);
  rename("Dinner, fixed");

  view.unmount();
  const second = await load();
  expect(name().value).toBe("Dinner, fixed");
  expect(note()).toBe(COPY);

  await follow(hashFor());
  expect(name().value).toBe("Dinner, fixed");
  expect(titles()).toEqual(["Dinner, fixed", "Mine"]);

  // From another bill, and on a fresh load
  await tap("Bills");
  await tap("+ New bill");
  expect(note()).toBeNull();
  second.unmount();
  window.history.replaceState(null, "", "/" + hashFor());
  await load();
  expect(name().value).toBe("Dinner, fixed");
  expect(titles()).toEqual(["Dinner, fixed", "Mine"]);
});

test("closes the line for that bill only, for good", async () => {
  const view = await load();
  await follow(hashFor());
  await tap("Close");
  expect(note()).toBeNull();
  view.unmount();
  await load();
  expect(note()).toBeNull();
  await follow(hashFor());
  expect(note()).toBeNull();
  await follow(hashFor({ ...dinner, tip: 5 }));
  expect(note()).toBe(COPY);
  expect(loadBills()).toHaveLength(2);
});

test("makes a new copy after theirs is deleted", async () => {
  jest.spyOn(window, "confirm").mockReturnValue(true);
  await load();
  await follow(hashFor());
  await tap("Clear all");
  expect(note()).toBeNull();
  expect(loadBills()).toEqual([]);
  await follow(hashFor());
  expect(titles()).toEqual(["Dinner"]);
});

test("opens the sender's own bill, without a copy or the line", async () => {
  await load(mine);
  const [own] = loadBills();
  const hash = hashFor({ ...dinner, billName: "Older" }, own.id);
  await follow(hash);
  await tap("Bills");
  await tap("+ New bill");
  await follow(hash);
  expect(name().value).toBe("Mine");
  expect(note()).toBeNull();
  expect(loadBills()).toEqual([own]);
});

test("puts a link at the end of the texted split", async () => {
  const writeText = jest.fn(() => Promise.resolve());
  navigator.clipboard = { writeText };
  await load({ ...mine, contributors: "Al, Bo", savedTaxRates: '{"CA":3}' });
  await tap("Text the split");
  const [text] = writeText.mock.calls[0];
  const [split, link] = text.split("\n\nOpen the bill:\n");
  expect(split).toMatch(/^Mine: \$20\.00\nAl \$10\.00/);
  expect(link).toMatch(/^http:\/\/localhost\/#b=1[\w-]+z$/);
});

test("says when a link doesn't work, and changes nothing", async () => {
  await load(mine);
  const before = JSON.stringify(window.localStorage);
  await follow(hashFor().slice(0, -9));
  expect(note()).toBe(BAD);
  expect(window.location.hash).toBe("");
  expect(JSON.stringify(window.localStorage)).toBe(before);
  expect(name().value).toBe("Mine");
});

test("shows names from a link as text", async () => {
  const bad = '<img src=x onerror="window.hacked=1">';
  await load();
  await follow(
    hashFor({ ...dinner, billName: bad, rowData: [{ ...rows[0], name: bad }] })
  );
  expect(name().value).toBe(bad);
  expect(document.querySelector("img[src=x]")).toBeNull();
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

test("still opens a copy that can't be saved, and says so", async () => {
  await load();
  failListSaves();
  await follow(hashFor());
  expect(name().value).toBe("Dinner");
  screen.getByText(/can't be saved on this device/);
});

test("asks before a link replaces an unsaved bill", async () => {
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  await load(mine);
  failListSaves();
  rename("Unsaved");
  await follow(hashFor());
  expect(confirm).toHaveBeenCalledWith(
    "This bill isn't saved on this device. Leave it anyway? You'll lose it."
  );
  expect(name().value).toBe("Unsaved");
  confirm.mockReturnValue(true);
  await follow(hashFor());
  expect(name().value).toBe("Dinner");
});
