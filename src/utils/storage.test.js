import { clearStorage, readItem, writeItem } from "./storage";

afterEach(() => {
  jest.restoreAllMocks();
  window.localStorage.clear();
});

test("reads, writes and clears saved values", () => {
  writeItem("tip", 5);
  expect(readItem("tip")).toBe("5");
  clearStorage();
  expect(readItem("tip")).toBeNull();
});

test("does not throw when storage is full or blocked", () => {
  const fail = () => {
    throw new Error("blocked");
  };
  ["getItem", "setItem", "clear"].forEach((method) =>
    jest.spyOn(Storage.prototype, method).mockImplementation(fail)
  );

  expect(readItem("tip")).toBeNull();
  expect(() => writeItem("tip", 5)).not.toThrow();
  expect(() => clearStorage()).not.toThrow();
});
