import { canSharePdf, deliverPdf } from "./sharePdf";

const named = (name) => Object.assign(new Error(name), { name });
let download;
let made;
const pdfMake = {
  createPdf: (definition) => {
    made.push(definition);
    return { getBlob: (done) => done(new Blob(["pdf"])), download };
  },
};
const deliver = (share) =>
  deliverPdf({
    pdfMake,
    makeDefinition: () => ({}),
    filename: "Lunch.pdf",
    share,
  });
const sharing = (share, canShare = () => true) =>
  Object.assign(navigator, { share: jest.fn(share), canShare });

beforeEach(() => {
  download = jest.fn();
  made = [];
});
afterEach(() => {
  delete navigator.share;
  delete navigator.canShare;
});

test("shares the PDF as a file, and doesn't download it", async () => {
  sharing(() => Promise.resolve());
  await deliver(true);
  const [{ files }] = navigator.share.mock.calls[0];
  expect(files[0].name).toBe("Lunch.pdf");
  expect(files[0].type).toBe("application/pdf");
  expect(download).not.toHaveBeenCalled();
});

test("does nothing when the share menu is closed", async () => {
  sharing(() => Promise.reject(named("AbortError")));
  await deliver(true);
  expect(download).not.toHaveBeenCalled();
});

test.each(["NotAllowedError", "DataError"])(
  "downloads when sharing fails with %s",
  async (name) => {
    sharing(() => Promise.reject(named(name)));
    await deliver(true);
    expect(download).toHaveBeenCalledWith("Lunch.pdf");
    // pdfmake gets a fresh definition each time
    expect(made[0]).not.toBe(made[1]);
  }
);

test("downloads when the file can't be shared", async () => {
  sharing(
    () => Promise.resolve(),
    () => false
  );
  expect(canSharePdf()).toBe(false);
  await deliver(true);
  expect(navigator.share).not.toHaveBeenCalled();
  expect(download).toHaveBeenCalledTimes(1);
});

test("downloads where there is no sharing", async () => {
  expect(canSharePdf()).toBe(false);
  await deliver(true);
  expect(download).toHaveBeenCalledTimes(1);
});

test("only downloads when not asked to share", async () => {
  sharing(() => Promise.resolve());
  expect(canSharePdf()).toBe(true);
  await deliver(false);
  expect(navigator.share).not.toHaveBeenCalled();
  expect(download).toHaveBeenCalledTimes(1);
});
