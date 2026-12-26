import { scrollNeeded } from "./keepInView";

const need = (rowTop, buttonBottom, bottom = 400, top = 0) =>
  scrollNeeded({
    row: { top: rowTop, bottom: rowTop + 52 },
    button: { bottom: buttonBottom },
    top,
    bottom,
  });

test("leaves the page alone when both show", () => {
  expect(need(100, 392)).toBe(0);
});

test("scrolls only as far as the button needs", () => {
  expect(need(350, 458)).toBe(66);
});

test("scrolls back to a row above the screen", () => {
  expect(need(-20, 90)).toBe(-28);
  expect(need(100, 208, 500, 150)).toBe(-58);
});

test("shows just the row when the button is too far below", () => {
  expect(need(100, 900)).toBe(0);
  expect(need(380, 900)).toBe(40);
});
