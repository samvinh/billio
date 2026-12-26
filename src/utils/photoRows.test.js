import { groupRows, rowText } from "./photoRows";

// A piece 30 high starting at x, on the row at y, on a page turned by angle
const piece = (text, x, y, { angle = 0, h = 30 } = {}) => {
  const w = text.length * 15;
  const cx = x + w / 2;
  return {
    text,
    cx: cx * Math.cos(angle) - y * Math.sin(angle),
    cy: cx * Math.sin(angle) + y * Math.cos(angle),
    w,
    h,
    angle,
  };
};

test("puts two columns found in any order back into rows", () => {
  const pieces = [
    piece("4.00", 600, 140),
    piece("Lime Soda", 50, 100),
    piece("Flat Bread", 50, 140),
    piece("3.00", 600, 100),
  ];
  expect(rowText(pieces)).toBe("Lime Soda 3.00\nFlat Bread 4.00");
});

test.each([0.08, -0.08])("keeps rows together on a page turned %s", (angle) => {
  const pieces = [0, 1, 2].flatMap((i) => [
    piece(`Dish number ${i}`, 50, 100 + i * 40, { angle }),
    piece(`${i}.50`, 700, 100 + i * 40, { angle }),
  ]);
  expect(rowText(pieces)).toBe(
    "Dish number 0 0.50\nDish number 1 1.50\nDish number 2 2.50"
  );
});

test("allows for uneven heights and follows curled paper", () => {
  const pieces = [
    piece("Big", 50, 100, { h: 44 }),
    piece("Plate", 200, 108, { h: 28 }),
    piece("of", 350, 118),
    piece("9.00", 500, 126, { h: 34 }),
    piece("Tea", 50, 160),
    piece("2.00", 500, 172),
  ];
  expect(groupRows(pieces).map((row) => row.map((p) => p.text))).toEqual([
    ["Big", "Plate", "of", "9.00"],
    ["Tea", "2.00"],
  ]);
});

test("leaves out an indented extra that has no price", () => {
  const pieces = [
    piece("1 Burger", 50, 100),
    piece("8.00", 600, 100),
    piece("No onion", 100, 140),
    piece("Pie", 50, 180),
    piece("5.00", 600, 180),
    piece("Thanks", 300, 220),
  ];
  expect(rowText(pieces)).toBe("1 Burger 8.00\nPie 5.00\nThanks");
});

test("mends the reader's usual slips", () => {
  const rows = ["AB0UT TOWN 6.00 X", "SOAP 2.440", "TOT AL 8.44", "Ta 1.00"];
  expect(rowText(rows.map((text, i) => piece(text, 50, i * 40)))).toBe(
    "ABOUT TOWN 6.00 X\nSOAP 2.44 0\nTOTAL 8.44\nTax 1.00"
  );
});
