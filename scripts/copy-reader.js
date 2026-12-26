// Puts the photo reader's engine in public/, so the site serves it itself. The
// version is in the folder name, so an update is never mixed with a cached copy.
const fs = require("fs");
const path = require("path");

const from = path.dirname(require.resolve("onnxruntime-web"));
const { version } = require(path.join(from, "../package.json"));
const to = path.join(__dirname, "../public/reader", `ort-${version}`);

fs.mkdirSync(to, { recursive: true });
[
  "ort.wasm.min.js",
  "ort-wasm-simd-threaded.mjs",
  "ort-wasm-simd-threaded.wasm",
].forEach((name) =>
  fs.copyFileSync(path.join(from, name), path.join(to, name))
);
