/* eslint-disable no-restricted-globals */
// Off the main thread: fetches the reader from this site and runs it. The
// browser caches the files, and the worker is ended after each photo.

import { readRows } from "./photoRead";

const ENGINE = "ort-1.22.0/";
// Sizes in bytes, for the loading bar
const FILES = [
  [`${ENGINE}ort-wasm-simd-threaded.wasm`, 11210254],
  ["PP-OCRv6_tiny_det.onnx", 1780590],
  ["en_PP-OCRv5_mobile_rec.onnx", 7848423],
];

const download = async (url, onBytes) => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${response.status} for ${url}`);
  if (!response.body?.getReader) return response.arrayBuffer();
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    length += value.length;
    onBytes(value.length);
  }
  const whole = new Uint8Array(length);
  chunks.reduce((at, chunk) => {
    whole.set(chunk, at);
    return at + chunk.length;
  }, 0);
  return whole.buffer;
};

const load = async (base) => {
  self.importScripts(`${base}${ENGINE}ort.wasm.min.js`);
  const { ort } = self;
  const expected = FILES.reduce((sum, [, size]) => sum + size, 0);
  let got = 0;
  const onBytes = (bytes) => {
    got += bytes;
    const progress = Math.min(0.95, got / expected);
    self.postMessage({ step: "loading", progress });
  };
  const [[wasm, det, rec], letters] = await Promise.all([
    Promise.all(FILES.map(([name]) => download(base + name, onBytes))),
    fetch(`${base}en_dict.json`).then((response) => response.json()),
  ]);
  // One thread needs no special headers from the site
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = base + ENGINE;
  ort.env.wasm.wasmBinary = wasm;
  ort.env.logLevel = "error";
  const session = (model) =>
    ort.InferenceSession.create(model, { logSeverityLevel: 3 });
  const find = await session(det);
  const read = await session(rec);
  self.postMessage({ step: "loading", progress: 1 });
  return { find, read, letters, Tensor: ort.Tensor };
};

self.onmessage = async ({ data: { image, base } }) => {
  let models;
  try {
    models = await load(base);
  } catch (error) {
    self.postMessage({ code: "load-failed" });
    return;
  }
  try {
    const text = await readRows(image, models, (progress) =>
      self.postMessage({ step: "reading", progress })
    );
    self.postMessage(text ? { text } : { code: "no-text" });
  } catch (error) {
    // Running out of memory on a picture ends up here
    self.postMessage({ code: "bad-image" });
  }
};
