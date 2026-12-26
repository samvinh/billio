// The two models run over a photo: one finds the text, one reads each piece

import { decode, detInput, findBoxes, recInput } from "./photoBoxes";
import { rowText } from "./photoRows";

// Chosen by measuring on real receipt photos
const FIND_SIDE = 1280;
const CROP = { side: 0.2 };
const MIN_SCORE = 0.5;

const run = async (session, Tensor, input) => {
  const tensor = new Tensor("float32", input.data, [
    1,
    3,
    input.height,
    input.width,
  ]);
  const result = await session.run({ [session.inputNames[0]]: tensor });
  return result[session.outputNames[0]];
};

// models is { find, read, letters, Tensor }. onProgress gets 0..1.
export const readRows = async (image, models, onProgress) => {
  const { find, read, letters, Tensor } = models;
  const input = detInput(image, FIND_SIDE);
  const map = await run(find, Tensor, input);
  const boxes = findBoxes(map.data, input);
  const pieces = [];
  for (let i = 0; i < boxes.length; i++) {
    onProgress?.(0.2 + (0.8 * i) / boxes.length);
    const scores = await run(read, Tensor, recInput(image, boxes[i], CROP));
    const { text, score } = decode(scores.data, scores.dims[2], letters);
    if (score >= MIN_SCORE) pieces.push({ ...boxes[i], text });
  }
  onProgress?.(1);
  return rowText(pieces);
};
