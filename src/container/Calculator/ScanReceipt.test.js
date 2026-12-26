import React, { StrictMode } from "react";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import Calculator from "./Calculator";
import { loadPdfMake } from "../../utils/loadPdfMake";
import { parseReceipt } from "../../utils/parseReceipt";
import { readPhoto } from "../../utils/readPhoto";

jest.mock("../../utils/loadPdfMake", () => ({ loadPdfMake: jest.fn() }));
jest.mock("../../utils/parseReceipt", () => ({ parseReceipt: jest.fn() }));
jest.mock("../../utils/readPhoto", () => ({ readPhoto: jest.fn() }), {
  virtual: true,
});

const found = {
  items: [{ name: "Burger", qty: 1, total: 12 }],
  discount: null,
  tax: 1,
  tip: null,
  subtotal: 12,
  total: 13,
  problems: [],
};

let reads; // one for each call: { file, options, resolve, reject }
let urls; // the object URLs not yet released
let picker; // calls to the file input's click

beforeEach(() => {
  window.localStorage.clear();
  loadPdfMake.mockResolvedValue({});
  parseReceipt.mockReturnValue(found);
  reads = [];
  readPhoto.mockImplementation(
    (file, options) =>
      new Promise((resolve, reject) => {
        reads.push({ file, options, resolve, reject });
      })
  );
  urls = new Set();
  let made = 0;
  URL.createObjectURL = () => {
    const url = `blob:${++made}`;
    urls.add(url);
    return url;
  };
  URL.revokeObjectURL = (url) => urls.delete(url);
  picker = jest
    .spyOn(HTMLInputElement.prototype, "click")
    .mockImplementation(function () {});
});
afterEach(() => jest.restoreAllMocks());

const settle = () =>
  act(() => new Promise((resolve) => setTimeout(resolve, 50)));
const load = async (wrapper) => {
  render(<Calculator />, { wrapper });
  await settle();
};
const button = (name) => screen.getByRole("button", { name });
const tap = (name) => fireEvent.click(button(name));
const dialog = () => screen.queryByRole("dialog");
const input = () => document.querySelector(".photo-input");
const photo = new File(["x"], "r.jpg", { type: "image/jpeg" });
const pick = async (file = photo) => {
  fireEvent.change(input(), { target: { files: file ? [file] : [] } });
  await settle();
};
const scan = async () => {
  tap("Scan receipt");
  await pick();
};
const last = () => reads[reads.length - 1];
const finish = async (text = "receipt text") => {
  await act(async () => last().resolve(text));
};
const fail = async (code, name = "Error") => {
  await act(async () =>
    last().reject(Object.assign(new Error(code), { code, name }))
  );
};
const progress = (step, value) =>
  act(() => last().options.onProgress({ step, progress: value }));
const bar = () => screen.getByRole("progressbar");
const stored = () => JSON.stringify({ ...window.localStorage });
const gone = () => waitFor(() => expect(dialog()).toBeNull());

test("opens the phone's picker, and nothing else until a pick", async () => {
  await load();
  expect(input().getAttribute("accept")).toBe("image/*");
  expect(input().hasAttribute("capture")).toBe(false);
  const before = stored();
  tap("Scan receipt");
  expect(picker).toHaveBeenCalledTimes(1);
  await pick(null);
  expect(dialog()).toBeNull();
  expect(stored()).toBe(before);
  expect(readPhoto).not.toHaveBeenCalled();
});

test.each([undefined, StrictMode])(
  "shows progress, then the check screen (%p)",
  async (wrapper) => {
    await load(wrapper);
    await scan();
    expect(last().file).toBe(photo);
    screen.getByText("Getting the reader ready");
    screen.getByText("Only slow the first time");
    screen.getByText("Your photo stays on your device.");
    expect(screen.getByAltText("Your receipt").src).toMatch(/^blob:/);
    // once the sheet has slid in
    await waitFor(() =>
      expect(document.activeElement.textContent).toBe("Scan receipt")
    );
    progress("loading", 0.4);
    expect(bar().getAttribute("aria-valuenow")).toBe("40");
    progress("reading", 0.25);
    screen.getByText("Reading your receipt");
    expect(screen.queryByText("Only slow the first time")).toBeNull();
    expect(bar().getAttribute("aria-valuenow")).toBe("25");

    await finish("the text");
    expect(parseReceipt).toHaveBeenCalledWith("the text");
    screen.getByRole("heading", { name: "Check the receipt" });
    expect(document.activeElement.textContent).toBe("Check the receipt");
    expect(stored()).not.toMatch(/the text|blob:/);

    tap("View photo");
    screen.getByAltText("Your receipt");
    expect(button("Hide photo").getAttribute("aria-expanded")).toBe("true");
    tap("Hide photo");
    expect(screen.queryByAltText("Your receipt")).toBeNull();

    tap("Add 1 item to bill");
    await gone();
    expect(urls.size).toBe(0);
    expect(document.activeElement).toBe(button("Scan receipt"));
  }
);

test("stops on Cancel and ignores what arrives late", async () => {
  await load();
  const before = stored();
  await scan();
  const { options } = last();
  tap("Cancel");
  expect(options.signal.aborted).toBe(true);
  await finish();
  await gone();
  expect(parseReceipt).not.toHaveBeenCalled();
  expect(urls.size).toBe(0);
  expect(stored()).toBe(before);

  // The next one starts clean
  await scan();
  screen.getByText("Getting the reader ready");
});

test.each([
  ["load-failed", /Check your connection/],
  ["bad-image", /couldn't be opened/],
  ["no-text", /No text found.*flat, in good light, filling the frame/],
  ["no-items", /No items found.*flat, in good light, filling the frame/],
  ["other", /couldn't be read/],
])("explains %s and offers two ways on", async (code, message) => {
  await load();
  await scan();
  if (code === "no-items") {
    parseReceipt.mockReturnValue({ ...found, items: [] });
    await finish();
  } else await fail(code);
  expect(screen.getByRole("alert").textContent).toMatch(message);
  expect(screen.queryByRole("progressbar")).toBeNull();

  tap("Try another photo");
  expect(picker).toHaveBeenCalledTimes(2);
  tap("Paste text instead");
  expect(screen.getByRole("textbox", { name: "Receipt text" }).value).toBe("");
  screen.getByRole("heading", { name: "Paste receipt" });
});

test("reads the same photo again when picked twice", async () => {
  await load();
  await scan();
  await fail("bad-image");
  tap("Try another photo");
  await pick();
  expect(reads).toHaveLength(2);
  expect(last().file).toBe(photo);
  expect(input().value).toBe("");
  expect(urls.size).toBe(1);
  await finish();
  screen.getByRole("heading", { name: "Check the receipt" });
});

test("offers another photo on Back, keeping corrections", async () => {
  await load();
  await scan();
  await finish();
  fireEvent.change(screen.getByLabelText("Item 1 name"), {
    target: { value: "Veggie burger" },
  });
  tap("Back");
  expect(screen.queryByRole("textbox")).toBeNull();
  button("Try another photo");
  button("Paste text instead");
  tap("Back to your items");
  expect(screen.getByLabelText("Item 1 name").value).toBe("Veggie burger");

  // A new photo replaces them, and a closed picker changes nothing
  tap("Back");
  tap("Try another photo");
  await pick(null);
  button("Back to your items");
  await pick();
  await finish();
  expect(screen.getByLabelText("Item 1 name").value).toBe("Burger");
});

test("has no thumbnail for pasted text", async () => {
  await load();
  await scan();
  await finish();
  tap("Back");
  tap("Paste text instead");
  fireEvent.change(screen.getByRole("textbox", { name: "Receipt text" }), {
    target: { value: "typed" },
  });
  tap("Read receipt");
  expect(screen.queryByRole("button", { name: "View photo" })).toBeNull();
  tap("Back");
  screen.getByRole("textbox", { name: "Receipt text" });
});
