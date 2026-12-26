import React, { StrictMode } from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import Calculator from "./Calculator";
import { loadPdfMake } from "../../utils/loadPdfMake";

jest.mock("../../utils/loadPdfMake", () => ({ loadPdfMake: jest.fn() }));

beforeEach(() => {
  window.localStorage.clear();
  loadPdfMake.mockResolvedValue({});
});
afterEach(() => jest.restoreAllMocks());

const rows = [{ id: "1", qty: 1, name: "Dinner", price: 90 }];
const saved = (key) => window.localStorage.getItem(key);
const settle = () =>
  act(() => new Promise((resolve) => setTimeout(resolve, 50)));
const load = async (values = {}, wrapper) => {
  Object.entries({ rowData: JSON.stringify(rows), ...values }).forEach(
    ([key, value]) => window.localStorage.setItem(key, value)
  );
  const view = render(<Calculator />, { wrapper });
  await settle();
  fireEvent.click(
    screen.getByRole("button", { name: "Tax, tip and discount" })
  );
  return view;
};
const change = (label, value) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
// Taps whichever of % and $ isn't on
const toggle = () =>
  fireEvent.click(
    screen.getByRole("button", {
      name: screen.queryByLabelText("Tax percent")
        ? "Tax in dollars"
        : "Tax as a percentage",
    })
  );
const leave = () => fireEvent.blur(screen.getByLabelText("Tax percent"));
const useAverage = () => screen.queryByRole("button", { name: "Use average" });
// "Label: $1.00" is a line of the totals; anything else is text on screen.
// A tax that isn't an estimate has its percent after the label.
const shows = (text) => {
  const [label, amount] = text.split(": $");
  if (amount === undefined) {
    return expect(screen.getByText(text)).toBeTruthy();
  }
  const lines = [...document.querySelectorAll(".totals .money-line")].map(
    (line) => line.textContent
  );
  const pattern = new RegExp(
    `^${label}(, [\\d.]+%)?\\$${amount.replace(".", "\\.")}$`
  );
  expect(lines).toContainEqual(expect.stringMatching(pattern));
};
const percent = () => screen.getByLabelText("Tax percent").value;

test("fills, saves and restores rates, and survives a reload", async () => {
  const view = await load();
  shows("Pick a state or type a rate");
  change("State", "CA");
  expect(percent()).toBe("9.03");
  shows("Estimated from the state average");
  shows("Tax, estimated: $8.13");
  expect(useAverage()).toBeNull();

  change("Tax percent", "8");
  shows("Your rate for California");
  shows("Tax: $7.20");
  expect(saved("savedTaxRates")).toBe("{}");
  leave();
  shows("Your saved rate for California");
  expect(saved("savedTaxRates")).toBe('{"CA":8}');

  change("Tax percent", "");
  shows("Enter a number from 0 to 100");
  expect(saved("savedTaxRates")).toBe('{"CA":8}');
  change("Tax percent", "120");
  shows("Tax: $0.00");
  expect(percent()).toBe("120");
  change("Tax percent", "8");
  leave();

  view.unmount();
  await load();
  expect(percent()).toBe("8");
  expect(screen.getByLabelText("State").value).toBe("CA");
  fireEvent.click(useAverage());
  expect(percent()).toBe("9.03");
  shows("Tax, estimated: $8.13");
  expect(saved("savedTaxRates")).toBe("{}");
  change("State", "");
  expect(percent()).toBe("9.03");
});

test("switches to dollars and back without moving the total", async () => {
  const view = await load();
  change("State", "CA");
  shows("Total: $98.13");
  toggle();
  expect(screen.getByLabelText("Tax amount").value).toBe("8.13");
  expect(screen.queryByLabelText("State")).toBeNull();
  shows("Total: $98.13");
  shows("Tax: $8.13");
  shows("Exact amount from the receipt");
  change("Tax amount", "-1");
  shows("Enter 0 or more");
  shows("Tax: $0.00");
  change("Tax amount", "5");

  view.unmount();
  await load();
  shows("Tax: $5.00");
  expect(saved("taxType")).toBe("absolute");
  toggle();
  expect(percent()).toBe("9.03");
  expect(screen.getByLabelText("State").value).toBe("CA");
  shows("Tax, estimated: $8.13");
});

test.each([
  ["a saved rate", { CA: 8 }, "8", "Tax: $0.00", "false"],
  ["the average", {}, "9.03", "Tax, estimated: $0.00", "true"],
])(
  "Clear All keeps the state and fills %s",
  async (_, rates, expected, line, estimated) => {
    jest.spyOn(window, "confirm").mockReturnValue(true);
    const view = await load({
      taxState: "CA",
      taxPercentage: expected,
      taxPercentEstimated: estimated,
      savedTaxRates: JSON.stringify(rates),
    });
    toggle();
    fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
    await settle();
    expect(percent()).toBe(expected);
    shows(line);

    // Clearing an already clear bill must not lose anything either
    fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
    await settle();
    view.unmount();
    await load({ rowData: "[]" });
    expect(percent()).toBe(expected);
    expect(screen.getByLabelText("State").value).toBe("CA");
    expect(saved("savedTaxRates")).toBe(JSON.stringify(rates));
    shows(line);
  }
);

test("Clear All with no state goes to 0", async () => {
  jest.spyOn(window, "confirm").mockReturnValue(true);
  await load({ taxType: "absolute", taxAmount: "5" });
  fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
  expect(percent()).toBe("0");
});

test("opens an older bill as before", async () => {
  await load({ taxPercentage: "8" });
  expect(percent()).toBe("8");
  expect(screen.getByLabelText("State").value).toBe("");
  shows("Tax: $7.20");
  shows("Total: $97.20");
});

test("keeps the rest of the bill when tax values are broken", async () => {
  await load({
    billName: "Lunch",
    taxType: "??",
    taxState: "XX",
    taxAmount: "lots",
    savedTaxRates: "{oops",
  });
  shows("Subtotal: $90.00");
  expect(screen.getByLabelText("Bill name").value).toBe("Lunch");
});

test("StrictMode doesn't lose the saved bill or rates", async () => {
  await load(
    {
      billName: "Lunch",
      taxState: "CA",
      taxPercentage: "8",
      savedTaxRates: '{"CA":8}',
    },
    StrictMode
  );
  shows("Tax: $7.20");
  expect(saved("savedTaxRates")).toBe('{"CA":8}');
  expect(saved("billName")).toBe("Lunch");
});

test("the exported PDF says the tax is estimated", async () => {
  const createPdf = jest.fn(() => ({ download: () => {} }));
  loadPdfMake.mockResolvedValue({ createPdf });
  await load();
  change("State", "CA");
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "Export PDF" }))
  );
  const { content } = createPdf.mock.calls[0][0];
  expect(content[content.length - 1].table.body).toContainEqual([
    "Tax (estimated)",
    expect.objectContaining({ text: "$8.13" }),
  ]);
});

// Type key by key, the way the field sees it
const typeIn = (...values) => {
  fireEvent.focus(screen.getByLabelText("Tax percent"));
  values.forEach((value) => change("Tax percent", value));
};
const rates = () => JSON.parse(saved("savedTaxRates"));
const chooseCalifornia = async (values) => {
  const view = await load(values);
  change("State", "CA");
  return view;
};

test("typing 120 saves no half-typed rate", async () => {
  await chooseCalifornia();
  typeIn("1", "12", "120");
  expect(rates()).toEqual({});
  leave();
  expect(rates()).toEqual({});
  expect(useAverage()).toBeTruthy();
});

test.each([
  ["no saved rate", {}],
  ["a saved rate", { CA: 8 }],
])("typing 9.5 then clearing it leaves %s alone", async (_, before) => {
  await chooseCalifornia({ savedTaxRates: JSON.stringify(before) });
  typeIn("9", "9.5", "9", "");
  leave();
  expect(rates()).toEqual(before);
  expect(useAverage()).toBeTruthy();
  fireEvent.click(useAverage());
  expect(percent()).toBe("9.03");
  expect(rates()).toEqual({});
});

test("focusing and leaving without typing saves nothing", async () => {
  await chooseCalifornia();
  fireEvent.focus(screen.getByLabelText("Tax percent"));
  fireEvent.keyDown(screen.getByLabelText("Tax percent"), { key: "Enter" });
  leave();
  expect(rates()).toEqual({});
  shows("Estimated from the state average");
});

test("Enter remembers the rate", async () => {
  await chooseCalifornia();
  typeIn("9", "9.5");
  shows("Your rate for California");
  fireEvent.keyDown(screen.getByLabelText("Tax percent"), { key: "Enter" });
  expect(rates()).toEqual({ CA: 9.5 });
  shows("Your saved rate for California");
});

test("choosing another state remembers the rate under the first", async () => {
  await chooseCalifornia();
  typeIn("9.5");
  change("State", "NY");
  expect(rates()).toEqual({ CA: 9.5 });
  expect(percent()).toBe("8.54");
  leave();
  expect(rates()).toEqual({ CA: 9.5 });
});

test("switching to dollars remembers the rate", async () => {
  await chooseCalifornia();
  typeIn("9.5");
  toggle();
  expect(rates()).toEqual({ CA: 9.5 });
  toggle();
  shows("Your saved rate for California");
});

test("Clear All remembers the rate and fills it", async () => {
  jest.spyOn(window, "confirm").mockReturnValue(true);
  await chooseCalifornia();
  typeIn("9.5");
  fireEvent.click(screen.getByRole("button", { name: "Clear all" }));
  await settle();
  expect(rates()).toEqual({ CA: 9.5 });
  expect(percent()).toBe("9.5");
  shows("Your saved rate for California");
});

test.each([
  ["no saved rate", {}],
  ["a saved rate", { CA: 8 }],
])("Use average discards what was typed, with %s", async (_, before) => {
  await chooseCalifornia({ savedTaxRates: JSON.stringify(before) });
  typeIn("9.5");
  expect(fireEvent.mouseDown(useAverage())).toBe(false); // keeps focus
  fireEvent.click(useAverage());
  leave();
  expect(rates()).toEqual({});
  expect(percent()).toBe("9.03");
  shows("Estimated from the state average");
});

test("reloading mid-typing keeps the percent but saves no rate", async () => {
  const view = await chooseCalifornia();
  typeIn("9.5");
  view.unmount();
  await load();
  expect(percent()).toBe("9.5");
  expect(rates()).toEqual({});
  shows("Your rate for California");
});

test("a kept average with no state asks for a state", async () => {
  await chooseCalifornia();
  change("State", "");
  shows("Pick a state or type a rate");
  shows("Tax, estimated: $8.13");
});
