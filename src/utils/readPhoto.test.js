import { loadImage } from "./photoImage";
import { startWorker } from "./photoWorkerStart";
import { readPhoto } from "./readPhoto";

jest.mock("./photoImage", () => ({ loadImage: jest.fn() }));
jest.mock("./photoWorkerStart", () => ({ startWorker: jest.fn() }));

// A worker that answers with these messages
const answering = (...messages) => {
  const worker = {
    terminate: jest.fn(),
    postMessage: jest.fn(() =>
      messages.forEach((data) => worker.onmessage({ data }))
    ),
  };
  startWorker.mockReturnValue(worker);
  return worker;
};

beforeEach(() => {
  loadImage.mockResolvedValue({ data: new Uint8Array(4), width: 1, height: 1 });
});

test("gives the text, reports progress and ends the worker", async () => {
  const loading = { step: "loading", progress: 1 };
  const worker = answering(loading, { text: "Pie 5.00" });
  const onProgress = jest.fn();
  await expect(readPhoto({}, { onProgress })).resolves.toBe("Pie 5.00");
  expect(onProgress).toHaveBeenLastCalledWith(loading);
  expect(worker.terminate).toHaveBeenCalled();
});

test.each(["load-failed", "bad-image", "no-text"])("rejects with %s", async (code) => {
  const worker = answering({ code });
  await expect(readPhoto({})).rejects.toMatchObject({ code });
  expect(worker.terminate).toHaveBeenCalled();
});

test("says when the file isn't a picture", async () => {
  loadImage.mockRejectedValue(new Error("no"));
  await expect(readPhoto({})).rejects.toMatchObject({ code: "bad-image" });
});

test("stops when aborted", async () => {
  const worker = answering();
  const controller = new AbortController();
  worker.postMessage.mockImplementation(() => controller.abort());
  await expect(
    readPhoto({}, { signal: controller.signal })
  ).rejects.toMatchObject({ name: "AbortError" });
  expect(worker.terminate).toHaveBeenCalled();
  await expect(
    readPhoto({}, { signal: controller.signal })
  ).rejects.toMatchObject({ name: "AbortError" });
});
