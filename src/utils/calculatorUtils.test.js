import {
  calculateBill,
  calculateDiscount,
  calculatePercentageTip,
  calculateSplitShares,
  calculateSubtotal,
  calculateTax,
  calculateTotal,
  createRowId,
  describeShare,
  emptyBill,
  getRowData,
  lineTotalCents,
  parseCellNumber,
  parseNumberInput,
  parseSavedRows,
  toNumber,
  withRowIds,
} from "./calculatorUtils";
import { handleAddItem, handleClearData } from "../handlers/handlers";

describe("toNumber", () => {
  test("converts numbers and numeric strings", () => {
    expect(toNumber(8.25)).toBe(8.25);
    expect(toNumber("8.25")).toBe(8.25);
    expect(toNumber("0", 1)).toBe(0);
  });

  test.each(["", "NaN", "abc", NaN, null, undefined, Infinity])(
    "uses the fallback for %p",
    (value) => {
      expect(toNumber(value)).toBe(0);
      expect(toNumber(value, 1)).toBe(1);
    }
  );
});

describe("parseNumberInput", () => {
  test("parses a typed number", () => {
    expect(parseNumberInput("12.5")).toBe(12.5);
    expect(parseNumberInput("0")).toBe(0);
  });

  test("keeps an emptied field empty instead of NaN", () => {
    expect(parseNumberInput("")).toBe("");
    expect(parseNumberInput(NaN)).toBe("");
  });
});

test("getRowData collects the data from every grid row", () => {
  const rows = [{ qty: 1, price: 2 }, { qty: 3, price: 4 }];
  const api = { forEachNode: (fn) => rows.forEach((data) => fn({ data })) };
  expect(getRowData(api)).toEqual(rows);
});

describe("parseCellNumber", () => {
  test.each([
    ["18.50", 18.5],
    [" 7 ", 7],
    ["-5", -5],
    ["12,5", 12.5],
    ["12,50", 12.5],
    ["1,200", 1200],
    ["1,200.50", 1200.5],
    ["", 0],
    [null, 0],
    ["abc", 0],
  ])("parses %p as %p", (value, expected) => {
    expect(parseCellNumber(value)).toBe(expected);
  });
});

describe("row IDs", () => {
  test("createRowId never repeats an ID", () => {
    const ids = Array.from({ length: 100 }, createRowId);
    expect(new Set(ids).size).toBe(100);
  });

  test("withRowIds adds IDs to older saved rows and keeps existing ones", () => {
    const [saved, older, another] = withRowIds([
      { id: "a", qty: 1, price: 2 },
      { qty: 3, price: 4 },
      { qty: 3, price: 4 },
    ]);
    expect(saved).toEqual({ id: "a", qty: 1, price: 2 });
    expect(older).toEqual({ id: expect.any(String), qty: 3, price: 4 });
    expect(older.id).not.toBe(another.id);
  });
});

describe("parseSavedRows", () => {
  test.each([
    null,
    undefined,
    "",
    "not json",
    '[{"qty":1',
    "null",
    "{}",
    "5",
    '"rows"',
    "true",
    "[]",
  ])("returns no rows for %p", (text) => {
    expect(parseSavedRows(text)).toEqual([]);
  });

  test("skips entries that aren't objects and keeps good rows", () => {
    const good = { id: "a", qty: 2, name: "Tea", price: 3 };
    const rows = parseSavedRows(
      JSON.stringify([null, 1, "x", true, [], good, { qty: 1, price: 4 }])
    );
    expect(rows).toEqual([good, { id: expect.any(String), qty: 1, price: 4 }]);
  });
});

describe("calculateSubtotal", () => {
  test("sums quantity times price", () => {
    expect(
      calculateSubtotal([
        { qty: 2, price: 10 },
        { qty: 1, price: 5.5 },
      ])
    ).toBe(25.5);
  });

  test("is 0 with no rows", () => {
    expect(calculateSubtotal([])).toBe(0);
  });

  test("skips rows with a missing or invalid quantity or price", () => {
    expect(
      calculateSubtotal([
        { qty: 1, price: 10 },
        { qty: 1 },
        { price: 5 },
        { qty: NaN, price: 5 },
      ])
    ).toBe(10);
  });
});

describe("lineTotalCents", () => {
  test.each([
    [1, 1.005, 101],
    [1.15, 3, 345],
    [1, 2.675, 268],
    [1.5, 0.01, 2],
    [1, -1.005, -101],
    [-1.15, 3, -345],
    [1, 10000000, 1000000000],
    ["2", "3.5", 700],
    [0, 5, 0],
    [1, -0.001, 0],
    [-1, 0, 0],
  ])("rounds %p x %p to %p cents", (qty, price, cents) => {
    expect(lineTotalCents({ qty, price })).toBe(cents); // toBe rejects -0
  });

  test.each([undefined, null, "", " ", "abc", NaN, Infinity, true])(
    "can't count a row with %p",
    (value) => {
      expect(lineTotalCents({ qty: value, price: 5 })).toBeNull();
      expect(lineTotalCents({ qty: 1, price: value })).toBeNull();
    }
  );
});

test("calculateSubtotal rounds each line before adding", () => {
  const row = { qty: 1, price: 1.005 };
  expect(calculateSubtotal([row, row, row])).toBe(3.03);
  expect(calculateSubtotal([{ qty: 1, price: 0.1 }, { qty: 1, price: 0.2 }]))
    .toBe(0.3);
});

describe("calculateBill", () => {
  const rows = [{ qty: 1, price: 50 }];

  test("resolves both tip types to dollars", () => {
    const options = { discountPercentage: 10, taxPercentage: 8 };
    const bill = {
      subtotal: 50,
      discount: 5,
      tax: 3.6,
      tip: 10,
      fees: 0,
      total: 58.6,
    };
    expect(
      calculateBill(rows, { ...options, tip: 20, tipType: "percentage" })
    ).toEqual(bill);
    expect(
      calculateBill(rows, { ...options, tip: "10", tipType: "absolute" })
    ).toEqual(bill);
  });

  test("rounds a dollar tip to cents", () => {
    expect(calculateBill(rows, { tip: 1.005 })).toMatchObject({
      tip: 1.01,
      total: 51.01,
    });
  });

  test.each(["", "abc", undefined, NaN])("treats %p options as 0", (value) => {
    expect(
      calculateBill(rows, {
        discountPercentage: value,
        taxPercentage: value,
        tip: value,
        tipType: value,
      })
    ).toEqual({
      subtotal: 50,
      discount: 0,
      tax: 0,
      tip: 0,
      fees: 0,
      total: 50,
    });
  });

  test("never returns -0", () => {
    const bill = calculateBill([{ qty: 1, price: -0.01 }], {
      discountPercentage: 10,
      taxPercentage: 8,
      tip: 10,
      tipType: "percentage",
    });
    Object.values(bill).forEach((value) =>
      expect(Object.is(value, -0)).toBe(false)
    );
  });
});

describe("calculateDiscount", () => {
  test("rounds to the nearest cent", () => {
    expect(calculateDiscount(100, 15)).toBe(15);
    expect(calculateDiscount(9.99, 10)).toBe(1);
  });

  test("is 0 when the discount is 0 or empty", () => {
    expect(calculateDiscount(100, 0)).toBe(0);
    expect(calculateDiscount(100, "")).toBe(0);
  });
});

test.each([100, 101, 150, 1000])(
  "calculateDiscount caps a %p%% discount at the subtotal",
  (percentage) => {
    [0, 100, 9.99, 0.7 + 0.1].forEach((subtotal) => {
      const discount = calculateDiscount(subtotal, percentage);
      expect(discount).toBe(subtotal);
      expect(calculateTax(subtotal, discount, 8.25)).toBe(0);
    });
  }
);

test("negative prices still work as coupons", () => {
  const rows = [
    { qty: 1, price: 20 },
    { qty: 1, price: -5 },
  ];
  expect(calculateSubtotal(rows)).toBe(15);
});

describe("calculateTax", () => {
  test("taxes the discounted subtotal", () => {
    expect(calculateTax(100, 20, 10)).toBe(8);
  });

  test("rounds to the nearest cent", () => {
    expect(calculateTax(9.99, 0, 8.25)).toBe(0.82);
  });

  test("is 0 when the tax is empty", () => {
    expect(calculateTax(100, 0, "")).toBe(0);
  });
});

test("calculatePercentageTip uses the full subtotal", () => {
  expect(calculatePercentageTip(50, 20)).toBe(10);
  expect(calculatePercentageTip(50, 0)).toBe(0);
});

test("calculatePercentageTip rounds to whole cents", () => {
  const tip = calculatePercentageTip(10.1, 25);
  expect(tip).toBe(2.53);
  expect(calculateTotal(10.1, 0, 0, tip)).toBe(12.63);
});

test("the parts shown always add up to the total", () => {
  const cents = (amount) => Math.round(amount * 100);
  const failures = [];
  for (let subtotalCents = 1; subtotalCents <= 3000; subtotalCents += 7) {
    const subtotal = subtotalCents / 100;
    [0, 10, 33.3, 100, 120].forEach((discountPercentage) => {
      [0, 8.25].forEach((taxPercentage) => {
        [0, 15, 18.5, 25].forEach((tipPercentage) => {
          const discount = calculateDiscount(subtotal, discountPercentage);
          const tax = calculateTax(subtotal, discount, taxPercentage);
          const tip = calculatePercentageTip(subtotal, tipPercentage);
          const total = calculateTotal(subtotal, discount, tax, tip);
          const sum =
            cents(subtotal) - cents(discount) + cents(tax) + cents(tip);
          if (cents(total) !== sum || cents(tip) / 100 !== tip) {
            failures.push([subtotal, discountPercentage, tipPercentage]);
          }
        });
      });
    });
  }
  expect(failures).toEqual([]);
});

test("calculateTotal subtracts the discount and adds tax and tip", () => {
  expect(calculateTotal(100, 20, 8, 15)).toBe(103);
  expect(calculateTotal(0.1, 0, 0.2, 0)).toBe(0.3);
});

describe("calculateSplitShares", () => {
  test.each([
    [10, 3, [[1, 3.34], [2, 3.33]]],
    [20, 3, [[2, 6.67], [1, 6.66]]],
    [9, 3, [[3, 3]]],
    [100, 4, [[4, 25]]],
    [0, 3, [[3, 0]]],
    [12.34, 1, [[1, 12.34]]],
    [0.02, 5, [[2, 0.01], [3, 0]]],
    [-10, 3, [[1, -3.34], [2, -3.33]]],
    [-0.02, 3, [[2, -0.01], [1, 0]]],
    [-0.001, 2, [[2, 0]]],
  ])("splits %p %p ways", (total, divisor, expected) => {
    expect(calculateSplitShares(total, divisor)).toEqual(
      expected.map(([people, amount]) => ({ people, amount }))
    );
  });

  test.each([0, -2, 2.5, "", "3", NaN, Infinity, null, undefined])(
    "returns no shares for a divisor of %p",
    (divisor) => {
      expect(calculateSplitShares(10, divisor)).toEqual([]);
    }
  );

  test("returns no shares for an invalid total", () => {
    expect(calculateSplitShares(NaN, 3)).toEqual([]);
  });

  test("always adds up to the exact total", () => {
    const failures = [];
    const totals = [123456.78, 999999.99];
    for (let cents = -500; cents <= 3000; cents++) totals.push(cents / 100);

    totals.forEach((total) => {
      for (let divisor = 1; divisor <= 25; divisor++) {
        const shares = calculateSplitShares(total, divisor);
        const people = shares.reduce((sum, share) => sum + share.people, 0);
        const cents = shares.reduce(
          (sum, share) => sum + share.people * Math.round(share.amount * 100),
          0
        );
        if (people !== divisor || cents !== Math.round(total * 100)) {
          failures.push([total, divisor]);
        }
      }
    });

    expect(failures).toEqual([]);
  });
});

test("describeShare says who pays what", () => {
  expect(describeShare({ people: 1, amount: 3.34 })).toBe("1 pays $3.34");
  expect(describeShare({ people: 2, amount: 3 })).toBe("2 pay $3.00");
});

test("handleAddItem adds a row, then saves", () => {
  const calls = [];
  const gridRef = {
    current: {
      api: { applyTransaction: ({ add }) => calls.push(add[0]) },
    },
  };

  handleAddItem(gridRef, () => calls.push("saved"))();

  expect(calls).toEqual([{ id: expect.any(String), qty: 1, price: 0 }, "saved"]);
});

describe("handleClearData", () => {
  const rows = [{ qty: 1, price: 10 }];
  const gridRef = {
    current: {
      api: {
        forEachNode: (fn) => rows.forEach((data) => fn({ data })),
        applyTransaction: () => {},
      },
    },
  };

  afterEach(() => jest.restoreAllMocks());

  test("resets every bill value, including the total and tip type", () => {
    jest.spyOn(window, "confirm").mockReturnValue(true);
    const setState = jest.fn();
    handleClearData(gridRef, setState)();
    expect(setState).toHaveBeenCalledWith(emptyBill);
    expect(emptyBill).toMatchObject({
      people: [],
      splitMode: "even",
      tipType: "absolute",
    });
    // Totals are worked out from the rows, and item costs are a preference
    ["subtotal", "discount", "tax", "total", "showItemCosts"].forEach((key) =>
      expect(emptyBill).not.toHaveProperty(key)
    );
  });

  test("changes nothing when the user cancels", () => {
    jest.spyOn(window, "confirm").mockReturnValue(false);
    const setState = jest.fn();
    handleClearData(gridRef, setState)();
    expect(setState).not.toHaveBeenCalled();
  });
});

describe("half cents round away from zero", () => {
  test("discount, tax, percentage tip and total", () => {
    expect(calculateDiscount(2.01, 50)).toBe(1.01);
    expect(calculateDiscount(1.15, 30)).toBe(0.35);
    expect(calculateDiscount(-2.01, 50)).toBe(-1.01);
    expect(calculateTax(2.01, 0, 50)).toBe(1.01);
    expect(calculateTax(1000000.01, 999999, 50)).toBe(0.51);
    expect(calculatePercentageTip(2.01, 50)).toBe(1.01);
    expect(calculatePercentageTip(1.15, 30)).toBe(0.35);
    expect(calculateTotal(0, 0, 0, 1.005)).toBe(1.01);
  });

  test("matches exact cent maths, and the parts add up to the total", () => {
    const cents = (dollars) => Math.round(dollars * 100);
    // whole numbers only, so the exact answer is easy to work out
    const exact = (amount, percentage) =>
      Math.floor((amount * percentage + 50) / 100);
    const failures = [];
    for (let amount = 1; amount <= 3000; amount++) {
      [5, 15, 30, 50, 55].forEach((percentage) => {
        const { subtotal, discount, tax, tip, total } = calculateBill(
          [{ qty: 1, price: amount / 100 }],
          {
            discountPercentage: percentage,
            taxPercentage: percentage,
            tip: percentage,
            tipType: "percentage",
          }
        );
        if (
          cents(discount) !== exact(amount, percentage) ||
          cents(tip) !== exact(amount, percentage) ||
          cents(tax) !== exact(amount - cents(discount), percentage) ||
          cents(total) !==
            cents(subtotal) - cents(discount) + cents(tax) + cents(tip)
        ) {
          failures.push([amount, percentage]);
        }
      });
    }
    expect(failures).toEqual([]);
  });
});

test.each([
  [["p1", "p2"], true],
  [[], true],
  ["p1", false],
  [[1], false],
  [["p1", null], false],
  [{}, false],
  [null, false],
])("parseSavedRows with sharedBy %p keeps it: %p", (sharedBy, kept) => {
  const row = { id: "a", qty: 1, price: 2 };
  expect(parseSavedRows(JSON.stringify([{ ...row, sharedBy }]))).toEqual([
    kept ? { ...row, sharedBy } : row,
  ]);
});

test("adds fees to the total, outside every percentage", () => {
  const rows = [{ qty: 1, price: 50 }];
  const options = {
    discountPercentage: 10,
    taxPercentage: 8,
    tip: 20,
    tipType: "percentage",
  };
  const without = calculateBill(rows, options);
  expect(calculateBill(rows, { ...options, fees: 3.42 })).toEqual({
    ...without,
    fees: 3.42,
    total: 62.02,
  });
  expect(calculateBill(rows, { fees: "2.5" }).total).toBe(52.5);
  ["", "abc", -1, NaN, Infinity, undefined].forEach((fees) =>
    expect(calculateBill(rows, { fees })).toMatchObject({
      fees: 0,
      total: 50,
    })
  );
});
