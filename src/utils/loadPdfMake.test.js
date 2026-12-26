beforeEach(() => jest.resetModules());

test("loads pdfmake once, with its fonts", async () => {
  const { loadPdfMake } = require("./loadPdfMake");
  const first = loadPdfMake();
  expect(loadPdfMake()).toBe(first);

  const pdfMake = await first;
  expect(typeof pdfMake.createPdf).toBe("function");
  expect(pdfMake.vfs["Roboto-Regular.ttf"]).toEqual(expect.any(String));
});

test("tries again after a failed load", async () => {
  let attempts = 0;
  jest.doMock("pdfmake/build/pdfmake", () => {
    attempts += 1;
    if (attempts === 1) throw new Error("offline");
    return { createPdf: () => {} };
  });
  const { loadPdfMake } = require("./loadPdfMake");

  await expect(loadPdfMake()).rejects.toThrow("offline");
  await expect(loadPdfMake()).resolves.toHaveProperty("createPdf");
});
