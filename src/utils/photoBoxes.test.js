import { decode, findBoxes, minRect } from "./photoBoxes";

test("finds a tilted rectangle", () => {
  const angle = 0.2;
  const corners = [[0, 0], [100, 0], [100, 20], [0, 20]].map(([x, y]) => [
    x * Math.cos(angle) - y * Math.sin(angle),
    x * Math.sin(angle) + y * Math.cos(angle),
  ]);
  const box = minRect(corners);
  expect(box.w).toBeCloseTo(100);
  expect(box.h).toBeCloseTo(20);
  expect(box.angle).toBeCloseTo(angle);
});

test("boxes each patch of likely text, grown back out", () => {
  const width = 64;
  const map = new Float32Array(width * 32);
  for (let y = 10; y < 16; y++) map.fill(0.9, y * width + 4, y * width + 40);
  const boxes = findBoxes(map, { width, height: 32, sx: 2, sy: 2 });
  expect(boxes).toHaveLength(1);
  expect(boxes[0].cx).toBeCloseTo(44);
  expect(boxes[0].cy).toBeCloseTo(26);
  expect(boxes[0].w).toBeGreaterThan(72);
  expect(boxes[0].h).toBeGreaterThan(12);
});

test("reads letters once each, with spaces", () => {
  const classes = 4;
  const best = [1, 1, 0, 1, 3, 2];
  const scores = best.flatMap((c) =>
    Array.from({ length: classes }, (_, i) => (i === c ? 0.9 : 0))
  );
  const { text, score } = decode(scores, classes, ["a", "b"]);
  expect(text).toBe("aa b");
  expect(score).toBeCloseTo(0.9);
});
