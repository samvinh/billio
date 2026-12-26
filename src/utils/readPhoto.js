// A receipt photo as text, one printed row to a line, read on the device. The
// reader is only downloaded when a photo is read, from this site, and the photo
// never leaves the browser.
//
// readPhoto(file, { onProgress, signal }) resolves to the text. onProgress gets
// { step: "loading" | "reading", progress: 0..1 }. It rejects with an
// AbortError, or an Error whose code is "load-failed", "bad-image" or "no-text".

const failure = (code) => Object.assign(new Error(code), { code });

const aborted = () =>
  Object.assign(new Error("Reading was stopped"), { name: "AbortError" });

// The worker's answer. Ending it is what frees the reader's memory.
const inWorker = async (image, onProgress, signal) => {
  let worker;
  let stop;
  try {
    const { startWorker } = await import("./photoWorkerStart");
    if (signal?.aborted) throw aborted();
    return await new Promise((resolve, reject) => {
      worker = startWorker();
      stop = () => reject(aborted());
      signal?.addEventListener("abort", stop);
      worker.onmessage = ({ data }) => {
        if (data.step) onProgress?.(data);
        else if (data.code) reject(failure(data.code));
        else resolve(data.text);
      };
      worker.onerror = () => reject(failure("load-failed"));
      const base = new URL(`${process.env.PUBLIC_URL || ""}/reader/`, window.location.href);
      worker.postMessage({ image, base: base.href }, [image.data.buffer]);
    });
  } catch (error) {
    throw error.name === "AbortError" || error.code
      ? error
      : failure("load-failed");
  } finally {
    signal?.removeEventListener("abort", stop);
    worker?.terminate();
  }
};

export const readPhoto = async (file, { onProgress, signal } = {}) => {
  if (signal?.aborted) throw aborted();
  onProgress?.({ step: "loading", progress: 0 });
  let image;
  try {
    const { loadImage } = await import("./photoImage");
    image = await loadImage(file);
  } catch (error) {
    throw failure(error.name === "ChunkLoadError" ? "load-failed" : "bad-image");
  }
  if (signal?.aborted) throw aborted();
  return inWorker(image, onProgress, signal);
};
