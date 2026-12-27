import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import ErrorBoundary from "./ErrorBoundary";
import { loadOpenBill, persist } from "../Calculator/billStore";
import { emptyBill } from "../../utils/calculatorUtils";
import { loadBills } from "../../utils/savedBills";

const { location } = window;

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  // jsdom can't reload, so stand in for it
  delete window.location;
  window.location = { reload: jest.fn() };
  // React logs every caught error
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  window.location = location;
  jest.restoreAllMocks();
});

const Broken = () => {
  throw new Error("broken");
};
const crash = () =>
  render(
    <ErrorBoundary>
      <Broken />
    </ErrorBoundary>
  );
const button = (name) => screen.queryByRole("button", { name });

const lunch = {
  ...emptyBill,
  billName: "Lunch",
  rowData: [{ id: "1", qty: 1, name: "Soup", price: 12 }],
  savedTaxRates: {},
  taxState: "",
  showItemCosts: false,
};
const stored = () => ({ ...window.localStorage });

test("shows the children while nothing is wrong", () => {
  render(
    <ErrorBoundary>
      <p>Fine</p>
    </ErrorBoundary>
  );
  expect(screen.getByText("Fine")).toBeTruthy();
});

test("shows the crash screen and leaves storage alone", () => {
  persist("b-1", lunch);
  const before = stored();
  crash();
  const heading = screen.getByRole("heading", { name: "Something went wrong" });
  expect(document.activeElement).toBe(heading);
  expect(
    screen.getByText("Your saved bills are still on this device.")
  ).toBeTruthy();
  expect(button("Start a new bill")).toBeNull();
  expect(stored()).toEqual(before);

  fireEvent.click(button("Reload"));
  expect(window.location.reload).toHaveBeenCalledTimes(1);
});

test("after a second crash, starts a blank bill and keeps the saved one", () => {
  persist("b-1", lunch);
  const saved = loadBills();
  crash().unmount();
  crash();
  fireEvent.click(button("Start a new bill"));

  expect(window.location.reload).toHaveBeenCalledTimes(1);
  expect(loadBills()).toEqual(saved);
  const open = loadOpenBill();
  expect(open.id).not.toBe("b-1");
  expect(open.bill.billName).toBe("");
  expect(open.bill.rowData).toEqual([]);
  expect(window.sessionStorage.getItem("crashed")).toBeNull();
});

test("asks before dropping a bill that can't be saved", () => {
  persist("b-1", lunch);
  window.localStorage.setItem("savedBills", "unreadable");
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  window.sessionStorage.setItem("crashed", "true");
  crash();
  fireEvent.click(button("Start a new bill"));

  expect(confirm).toHaveBeenCalled();
  expect(window.location.reload).not.toHaveBeenCalled();
  expect(window.localStorage.getItem("billName")).toBe("Lunch");
});
