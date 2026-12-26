import { parseReceipt, PROBLEMS } from "./parseReceipt";

// Made-up receipts, laid out the ways copied photos come out
const read = (...lines) => parseReceipt(lines.join("\n"));
const item = (name, total, qty = 1) => ({ name, qty, total });
const empty = {
  items: [],
  fees: [],
  discount: null,
  tax: null,
  tip: null,
  subtotal: null,
  total: null,
  problems: ["no-items", "no-total"],
};

test("reads names and prices that alternate", () => {
  expect(
    read(
      "Blue Door Kitchen",
      "88 Juniper Street",
      "Table 4",
      "Garden Salad",
      "8.25",
      "2 x Fish Tacos",
      "14.00",
      "Subtotal",
      "22.25",
      "Tax",
      "1.78",
      "Total",
      "24.03",
      "Thank you!"
    )
  ).toEqual({
    fees: [],
    items: [item("Garden Salad", 8.25), item("Fish Tacos", 14, 2)],
    discount: null,
    tax: 1.78,
    tip: null,
    subtotal: 22.25,
    total: 24.03,
    problems: [],
  });
});

test("reads price on the same line, a tip and the change", () => {
  const receipt = read(
    "Miso Soup $4.00",
    "Ramen $13.50",
    "Subtotal $17.50",
    "Sales Tax $1.40",
    "Service Charge $3.15",
    "Total $22.05",
    "Cash $40.00",
    "Change $17.95",
    "Suggested Tip",
    "18% = $3.15"
  );
  expect(receipt).toMatchObject({
    tax: 1.4,
    tip: 3.15,
    subtotal: 17.5,
    total: 22.05,
    problems: [],
  });
  expect(receipt.items).toHaveLength(2);
});

test("reads names as one block and prices as another, with misreads", () => {
  expect(
    read(
      "CORNER",
      "03/02/2026 6:10 PM",
      "Order 51",
      "1 6 Wing Basket",
      "& Ranch Dip",
      "1L Potato Tots",
      "NO Ice",
      "2 Soft Serve",
      "Discoumt",
      "▪.",
      "Subtota1",
      "Tax",
      "Carry Out Total",
      "8.99",
      "4. 49",
      "3,00",
      "2.00",
      "14.48",
      "1•16",
      "15.64",
      "Cash",
      "15.64"
    )
  ).toEqual({
    fees: [],
    items: [
      item("6 Wing Basket & Ranch Dip", 8.99),
      item("L Potato Tots", 4.49),
      item("Soft Serve", 3, 2),
    ],
    discount: 2,
    tax: 1.16,
    tip: null,
    subtotal: 14.48,
    total: 15.64,
    problems: [],
  });
});

test("adds priced extras to their item and skips free ones", () => {
  expect(
    read(
      "House Burger",
      "Add Cheddar",
      "No Onion",
      "Lemonade (2 @3.00)",
      "11.00",
      "1.50",
      "6.00",
      "Subtotal",
      "18.50",
      "Total",
      "18.50"
    ).items
  ).toEqual([item("House Burger", 12.5), item("Lemonade", 6, 2)]);
});

test("reads a quantity and unit price on their own line", () => {
  expect(
    read("2 @ 6.50", "Falafel Wrap", "13.00", "Total", "13.00").items
  ).toEqual([item("Falafel Wrap", 13, 2)]);
});

test("takes a coupon off as the discount", () => {
  expect(
    read(
      "Latte",
      "Scone",
      "Free Scone Coupon",
      "4.50",
      "3.25",
      "(3.25)",
      "Subtotal",
      "Tax",
      "Total",
      "4.50",
      "0.36",
      "4.86"
    )
  ).toMatchObject({
    items: [item("Latte", 4.5), item("Scone", 3.25)],
    discount: 3.25,
    total: 4.86,
    problems: [],
  });
});

test("adds a discount under the subtotal to a coupon above it", () => {
  expect(
    read(
      "Bagel 3.50",
      "Tea 6.00",
      "Coupon -1.00",
      "Subtotal 8.50",
      "Tax 0.60",
      "Discount -2.00",
      "Total 7.10"
    )
  ).toMatchObject({ discount: 3, total: 7.1, problems: [] });
});

const fee = (name, amount) => ({ name, amount });

test("lists a delivery fee as a fee, not an item", () => {
  const receipt = read("Pizza 14.00", "Delivery Fee 3.00", "Total 17.00");
  expect(receipt.items).toEqual([item("Pizza", 14)]);
  expect(receipt).toMatchObject({
    fees: [fee("Delivery Fee", 3)],
    total: 17,
    problems: [],
  });
});

test("reads a labeled surcharge under the subtotal as a fee", () => {
  const receipt = read(
    "Pierogi 7.00",
    "Lemonade 3.00",
    "Goulash 10.00",
    "Duck Confit 34.00",
    "Short Rib 25.00",
    "Gnocchi 17.00",
    "Schnitzel 18.00",
    "Subtotal 114.00",
    "Admin Fee (3.00%) $3.42",
    "Tax 7.11",
    "Total 124.53"
  );
  expect(receipt.items).toHaveLength(7);
  expect(receipt).toMatchObject({
    fees: [fee("Admin Fee (3.00%)", 3.42)],
    tax: 7.11,
    tip: null,
    subtotal: 114,
    total: 124.53,
    problems: [],
  });
});

test("keeps a service charge and gratuity as tip", () => {
  const receipt = read(
    "Ramen 20.00",
    "Subtotal 20.00",
    "Service Charge 3.60",
    "Total 23.60"
  );
  expect(receipt).toMatchObject({ tip: 3.6, fees: [] });
});

test("reports no items when every line is a fee", () => {
  const receipt = read("Delivery Fee 3.00", "Total 3.00");
  expect(receipt.items).toEqual([]);
  expect(receipt.problems).toContain("no-items");
});

test("repairs a dollar sign read as a 5 when the sums confirm it", () => {
  const receipt = read(
    "Dumplings",
    "Green Tea",
    "Noodles",
    "$7.00",
    "52.50",
    "$9.00",
    "Subtotal",
    "$18.50",
    "Total",
    "$18.50"
  );
  expect(receipt.items.map((i) => i.total)).toEqual([7, 2.5, 9]);
  expect(receipt.problems).toEqual([]);
});

test("isn't fooled by food that sounds like a total", () => {
  expect(
    read(
      "Steak Tips 14.00",
      "Au Gratin Potatoes 6.00",
      "Gluten Free Pasta 12.00",
      "Total 32.00"
    )
  ).toMatchObject({ total: 32, tip: null, discount: null, problems: [] });
});

describe("totals printed as a block", () => {
  const names = ["Gnocchi", "Risotto"];
  const amounts = (...rest) => ["14.00", "16.00", "30.00", ...rest];

  test("lists a surcharge as an item, never as tax", () => {
    const receipt = read(
      ...names,
      "Subtotal",
      "Tax",
      "Staff Benefit",
      "Total",
      ...amounts("2.40", "1.20", "33.60")
    );
    expect(receipt.items).toHaveLength(2);
    expect(receipt.fees).toEqual([{ name: "Staff Benefit", amount: 1.2 }]);
    expect(receipt).toMatchObject({ tax: 2.4, total: 33.6, problems: [] });
  });

  test("keeps the reading when only the total is misread", () => {
    const receipt = read(
      ...names,
      "Subtotal",
      "Tax",
      "Total",
      ...amounts("2.40", "32.90")
    );
    expect(receipt.items).toEqual([
      item("Gnocchi", 14),
      item("Risotto", 16),
    ]);
    expect(receipt).toMatchObject({
      tax: 2.4,
      total: 32.9,
      problems: ["sums-dont-match"],
    });
  });

  test("adds several taxes and skips the parts of a subtotal", () => {
    expect(
      read(
        ...names,
        "Food Total",
        "Alcohol Total",
        "Sub Total",
        "Tax 1",
        "Tax 2",
        "Total",
        "14.00",
        "16.00",
        "14.00",
        "16.00",
        "30.00",
        "2.00",
        "1.00",
        "33.00"
      )
    ).toMatchObject({ subtotal: 30, tax: 3, total: 33, problems: [] });
  });
});

test("leaves the price of one out of the amounts", () => {
  expect(
    read(
      "2 @ 7.00",
      "Gnocchi",
      "3 Meatballs @",
      "4.00",
      "14.00",
      "12.00",
      "Total",
      "26.00"
    )
  ).toMatchObject({
    items: [item("Gnocchi", 14, 2), item("Meatballs", 12, 3)],
    problems: [],
  });
});

test("counts promos once when a discount total repeats them", () => {
  expect(
    read(
      "Sandwich",
      "Free Drink",
      "Free Side",
      "Cola",
      "8.00",
      "(2.00)",
      "(3.00)",
      "5.00",
      "Subtotal",
      "Total",
      "Discount Total",
      "8.00",
      "8.00",
      "(5.00)"
    )
  ).toMatchObject({
    items: [item("Sandwich", 8), item("Cola", 5)],
    discount: 5,
    problems: [],
  });
});

test("skips the address, wrapped sizes and choices", () => {
  const receipt = read(
    "Shop 4 / Harbourside",
    "Docklands VIC 3008",
    "TAX INVOICE",
    "1 Ginger Beer",
    "(Bottle)",
    "Nachos",
    "$Sauce",
    "Hot Sauce",
    "A12 2 Sliders",
    "6.00",
    "12.00",
    "9.00",
    "Sub Total",
    "27.00",
    "Total",
    "27.00"
  );
  expect(receipt.items).toEqual([
    item("Ginger Beer (Bottle)", 6),
    item("Nachos", 12),
    item("Sliders", 9, 2),
  ]);
  expect(receipt.problems).toEqual([]);
});

test("asks to check when a heading may have taken a lost name's place", () => {
  expect(
    read("Harbor Cafe", "Soup", "5.00", "7.00", "Total", "12.00").problems
  ).toContain("prices-unmatched");
});

describe("says when it can't be sure", () => {
  const blocks = (names, amounts) =>
    read(...names, "Subtotal", "Tax", "Total", ...amounts);

  test("a price is lost", () => {
    const { problems, items } = blocks(
      ["Soup", "Salad", "Pasta"],
      ["5.00", "7.00", "24.00", "2.00", "26.00"]
    );
    expect(problems).toEqual(["prices-unmatched", "sums-dont-match"]);
    // Nothing is made up to fill the gap
    expect(items.map((i) => i.total)).toEqual([5, 7, null]);
  });

  test("a name is lost, though the sums are right", () => {
    expect(
      blocks(
        ["Soup", "Pasta"],
        ["5.00", "7.00", "9.00", "21.00", "1.00", "22.00"]
      ).problems
    ).toContain("prices-unmatched");
  });

  test("a price is misread", () => {
    expect(
      read("Soup 5.00", "Pasta 17.00", "Subtotal 21.00", "Total 21.00").problems
    ).toContain("sums-dont-match");
  });

  test("there is no total", () => {
    expect(read("Soup 5.00", "Pasta 7.00").problems).toContain("no-total");
  });

  test("the tax is misread and the cash looks like a total", () => {
    expect(
      read(
        "Soup 5.00",
        "Pasta 7.00",
        "Tax 7.00",
        "Total 13.00",
        "Cash 18.00",
        "Change 5.00"
      ).problems
    ).toContain("sums-dont-match");
  });
});

describe("strange text", () => {
  const known = (receipt) =>
    receipt.problems.every((code) => PROBLEMS.includes(code));

  test("nothing at all", () => {
    [undefined, null, "", "  \n \n"].forEach((text) =>
      expect(parseReceipt(text)).toEqual(empty)
    );
  });

  test("a paragraph, emoji and symbols", () => {
    const novel =
      "It was the kind of evening when nobody in the harbor town wanted " +
      "to go home, and the lamps stayed lit until well past midnight.";
    expect(parseReceipt(novel)).toEqual(empty);
    ["🍕🍔🌮\n🎉", "((((\n$$$\n....", "@@@ 8 @\n(2 @\n+ $"].forEach((text) =>
      expect(known(parseReceipt(text))).toBe(true)
    );
  });

  test("only prices, only names", () => {
    expect(read("4.00", "5.00", "6.00").problems).toContain("prices-unmatched");
    expect(read("Soup", "Salad", "Pasta")).toEqual(empty);
  });

  test("Windows line breaks", () => {
    expect(parseReceipt("Soup\r\n5.00\r\nTotal\r\n5.00\r\n")).toMatchObject({
      items: [item("Soup", 5)],
      total: 5,
      problems: [],
    });
  });

  test.each([
    ["names and prices", (i) => (i % 2 ? "5.00" : "Soup")],
    ["one amount", () => "1.00"],
    ["priced lines", (i) => `Soup ${i % 9}.00`],
    ["labels", (i) => ["Tax", "1.00", "Total", "Tip"][i % 4]],
    ["subtotals", (i) => (i % 2 ? "1.00" : "Subtotal")],
    ["totals that add up", (i) => ["Tax", "0.10", "1.00", "1.10"][i % 4]],
    ["unclosed brackets", () => "(1 ".repeat(300)],
    ["spaces", () => `a${" ".repeat(500)}1`],
    ["digits", () => "1,111".repeat(100)],
  ])("5,000 lines of %s are quick", (_, line) => {
    const text = Array.from({ length: 5000 }, (unused, i) => line(i)).join("\n");
    const start = performance.now();
    const receipt = parseReceipt(text);
    expect(performance.now() - start).toBeLessThan(200);
    expect(receipt.problems).toContain("too-long");
    expect(known(receipt)).toBe(true);
  });
});

test("allows a tax amount that lost its label", () => {
  expect(
    read("Soup 5.00", "Pie 7.00", "Subtotal 12.00", "1.00", "Total 13.00")
  ).toMatchObject({ tax: 1, total: 13, problems: [] });
});

describe("store receipts", () => {
  test.each(["X", "\u0425", "\u03a7", "O", "0", "TF"])(
    "reads prices followed by the tax flag %s",
    (flag) => {
      const receipt = read(
        "PAPER TOWELS 001122334455",
        `6.25 ${flag}`,
        "DISH SOAP 009988776655 F",
        `2.40 ${flag}`,
        "SUBTOTAL",
        "8.65",
        "TAX 1",
        "0.50",
        "TOTAL",
        "9.15"
      );
      expect(receipt).toMatchObject({
        items: [
          { name: "PAPER TOWELS", qty: 1, total: 6.25 },
          { name: "DISH SOAP", qty: 1, total: 2.4 },
        ],
        subtotal: 8.65,
        tax: 0.5,
        total: 9.15,
        problems: [],
      });
    }
  );

  test("takes item codes off names, and leaves short numbers", () => {
    const receipt = read(
      "BATTERY AA12 0112233445566| 4.00 X",
      "SPONGE 3000 5.00 0",
      "Total 9.00"
    );
    expect(receipt.items.map((i) => i.name)).toEqual([
      "BATTERY AA12",
      "SPONGE 3000",
    ]);
    expect(receipt.items.map((i) => i.total)).toEqual([4, 5]);
  });
});

describe("one unusable line", () => {
  const receipt = (second, ...above) =>
    read(
      ...above,
      "PAPER TOWELS 001122334455",
      "6.25 X",
      second,
      "2.40 X",
      "BATH MAT 004455667788",
      "3.10 X",
      "Subtotal:",
      "11.75",
      "Total:",
      "11.75"
    );

  test.each([":", ";", ".", ",", "|", "'", " F:"])(
    "a %s after an item code is only a speck",
    (mark) => {
      const got = receipt(`DISH SOAP 009988776655${mark}`, "Server:");
      expect(got.items.map((i) => i.name)).toEqual([
        "PAPER TOWELS",
        "DISH SOAP",
        "BATH MAT",
      ]);
      expect(got).toMatchObject({ subtotal: 11.75, total: 11.75 });
      expect(got.problems).toEqual([]);
    }
  );

  test.each([[[]], [["CORNER MARKET"]]])(
    "leaves only its own item unnamed, under %j",
    (heading) => {
      const got = receipt("Lane: 4:", ...heading);
      expect(got.items).toEqual([
        { name: "PAPER TOWELS", qty: 1, total: 6.25 },
        { name: "", qty: 1, total: 2.4 },
        { name: "BATH MAT", qty: 1, total: 3.1 },
      ]);
      expect(got.problems).toEqual(["prices-unmatched"]);
    }
  );
});

describe("large bills and unit prices", () => {
  test.each([".", ","])("reads six figures with a %s for cents", (mark) => {
    const got = read(
      `Banquet 120000${mark}00`,
      "Toast 500.00",
      `Subtotal 120500${mark}00`,
      "Tax 100.00",
      "Total 120600.00"
    );
    expect(got.items.map((i) => i.total)).toEqual([120000, 500]);
    expect(got).toMatchObject({ subtotal: 120500, total: 120600 });
    expect(got.problems).toEqual([]);
  });

  test("leaves long numbers without cents alone", () => {
    const got = read("Soup 5.00", "Ref 5551234", "4445556", "Total 5.00");
    expect(got.items).toEqual([{ name: "Soup", qty: 1, total: 5 }]);
    expect(got.total).toBe(5);
  });

  test("keeps the price of one out of the name", () => {
    const got = read("6 LIME SODA @ 3.00 18.00", "Total 18.00");
    expect(got.items).toEqual([{ name: "LIME SODA", qty: 6, total: 18 }]);
  });

  test.each(["@", "€"])("takes %s and a unit price when it multiplies", (at) => {
    const got = read(
      `6 LIME SODA ${at} 3.00`,
      "3",
      `ICED TEA ${at} 4.00`,
      "18.00",
      "12.00",
      "Total 30.00"
    );
    expect(got.items).toEqual([
      { name: "LIME SODA", qty: 6, total: 18 },
      { name: "ICED TEA", qty: 3, total: 12 },
    ]);
    expect(got.problems).toEqual([]);
  });

  test.each(["7 € 3.00", "7 8 3.00"])("reads %s as seven of them", (line) => {
    const got = read(line, "LIME SODA 21.00", "Total 21.00");
    expect(got.items).toEqual([{ name: "LIME SODA", qty: 7, total: 21 }]);
  });

  test("reads an 8 for the @ under its count", () => {
    const got = read("12", "8 3.00", "LIME SODA", "36.00", "Total 36.00");
    expect(got.items).toEqual([{ name: "LIME SODA", qty: 12, total: 36 }]);
  });

  test("finds a unit price listed apart from its name", () => {
    const got = read(
      "5 GREEN",
      "APPLE @",
      "Toast",
      "4.00",
      "20.00",
      "6.00",
      "Total 26.00"
    );
    expect(got.items).toEqual([
      { name: "GREEN APPLE", qty: 5, total: 20 },
      { name: "Toast", qty: 1, total: 6 },
    ]);
  });

  test("keeps prices in euros", () => {
    const got = read("Coffee € 3.50", "2 Cake € 2.00", "Total 5.50");
    expect(got.items.map((i) => i.total)).toEqual([3.5, 2]);
  });
});

test("doesn't take a priced line under the total for an item", () => {
  expect(
    read(
      "Soup 5.00",
      "Pie 7.00",
      "Subtotal 12.00",
      "Tax 1.00",
      "Total 13.00",
      "Cardd 13.00"
    )
  ).toMatchObject({
    items: [{ name: "Soup" }, { name: "Pie" }],
    total: 13,
    problems: [],
  });
});
