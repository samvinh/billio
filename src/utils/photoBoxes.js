// Where the text is in a photo, and each piece of it cut out straight. Images
// are { width, height, data } with RGBA bytes, as canvas gives them.
// A box is { cx, cy, w, h, angle }, with w running along the angle.

const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

// The finder's input: sides in steps of 32, colors in BGR order
export const detInput = (image, maxSide) => {
  const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
  const step = (side) => Math.max(32, Math.round((side * scale) / 32) * 32);
  const width = step(image.width);
  const height = step(image.height);
  const data = new Float32Array(3 * width * height);
  const sx = image.width / width;
  const sy = image.height / height;
  const rgb = [0, 0, 0];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      sample(image, (x + 0.5) * sx - 0.5, (y + 0.5) * sy - 0.5, rgb);
      for (let c = 0; c < 3; c++) {
        data[c * width * height + y * width + x] =
          (rgb[2 - c] / 255 - MEAN[c]) / STD[c];
      }
    }
  }
  return { data, width, height, sx, sy };
};

// The color between pixels, written into out
const sample = (image, x, y, out) => {
  const { width, height, data } = image;
  const px = Math.min(Math.max(x, 0), width - 1);
  const py = Math.min(Math.max(y, 0), height - 1);
  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  const x1 = Math.min(x0 + 1, width - 1);
  const y1 = Math.min(y0 + 1, height - 1);
  const fx = px - x0;
  const fy = py - y0;
  for (let c = 0; c < 3; c++) {
    const at = (col, row) => data[(row * width + col) * 4 + c];
    out[c] =
      (at(x0, y0) * (1 - fx) + at(x1, y0) * fx) * (1 - fy) +
      (at(x0, y1) * (1 - fx) + at(x1, y1) * fx) * fy;
  }
};

const cross = (o, a, b) =>
  (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

const hull = (points) => {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list) => {
    const out = [];
    list.forEach((p) => {
      while (
        out.length > 1 &&
        cross(out[out.length - 2], out[out.length - 1], p) <= 0
      ) {
        out.pop();
      }
      out.push(p);
    });
    out.pop();
    return out;
  };
  return [...half(sorted), ...half(sorted.reverse())];
};

// The smallest tilted rectangle around the points
export const minRect = (points) => {
  const corners = hull(points);
  let best = null;
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length];
    const angle = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity];
    corners.forEach(([x, y]) => {
      const u = x * cos + y * sin;
      const v = y * cos - x * sin;
      left = Math.min(left, u);
      right = Math.max(right, u);
      top = Math.min(top, v);
      bottom = Math.max(bottom, v);
    });
    const area = (right - left) * (bottom - top);
    if (!best || area < best.area) {
      const u = (left + right) / 2;
      const v = (top + bottom) / 2;
      best = {
        area,
        cx: u * cos - v * sin,
        cy: u * sin + v * cos,
        w: right - left,
        h: bottom - top,
        angle,
      };
    }
  });
  return best && level(best);
};

// The same rectangle with its angle within 45 degrees of level
const level = ({ cx, cy, w, h, angle }) => {
  let turned = angle;
  let [long, short] = [w, h];
  while (turned > Math.PI / 4) {
    turned -= Math.PI / 2;
    [long, short] = [short, long];
  }
  while (turned <= -Math.PI / 4) {
    turned += Math.PI / 2;
    [long, short] = [short, long];
  }
  return { cx, cy, w: long, h: short, angle: turned };
};

// The finder's map of likely text as boxes on the photo
export const findBoxes = (map, { width, height, sx, sy }, options = {}) => {
  const { threshold = 0.2, minScore = 0.4, unclip = 1.4 } = options;
  const seen = new Uint8Array(width * height);
  const stack = new Int32Array(width * height);
  const boxes = [];
  for (let start = 0; start < seen.length; start++) {
    if (seen[start] || map[start] <= threshold) continue;
    const edge = [];
    let score = 0;
    let count = 0;
    let top = 0;
    stack[top++] = start;
    seen[start] = 1;
    while (top) {
      const at = stack[--top];
      const x = at % width;
      const y = (at - x) / width;
      score += map[at];
      count += 1;
      // Off the map counts as no text
      const around = [
        x > 0 ? at - 1 : -1,
        x < width - 1 ? at + 1 : -1,
        y > 0 ? at - width : -1,
        y < height - 1 ? at + width : -1,
      ];
      let inside = true;
      for (const next of around) {
        if (next < 0 || map[next] <= threshold) {
          inside = false;
        } else if (!seen[next]) {
          seen[next] = 1;
          stack[top++] = next;
        }
      }
      if (!inside) {
        edge.push([x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]);
      }
    }
    if (count < 10 || score / count < minScore) continue;
    const box = minRect(edge.map(([x, y]) => [x * sx, y * sy]));
    if (!box || box.h < 3) continue;
    // The map marks the middle of the letters, so grow back out
    const grow = (box.w * box.h * unclip) / (2 * (box.w + box.h));
    boxes.push({ ...box, w: box.w + 2 * grow, h: box.h + 2 * grow });
  }
  return boxes;
};

const REC_HEIGHT = 48;
const REC_MAX_WIDTH = 1600;

// One box, straightened, as the reader's input
export const recInput = (image, { cx, cy, w: found, h, angle }, options = {}) => {
  const { side = 0, pad = 0 } = options;
  const w = found + side * h;
  const used = Math.min(
    REC_MAX_WIDTH,
    Math.max(16, Math.ceil((REC_HEIGHT * w) / h))
  );
  const width = Math.max(used, pad);
  const data = new Float32Array(3 * width * REC_HEIGHT);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const rgb = [0, 0, 0];
  for (let y = 0; y < REC_HEIGHT; y++) {
    const v = ((y + 0.5) / REC_HEIGHT - 0.5) * h;
    for (let x = 0; x < used; x++) {
      const u = ((x + 0.5) / used - 0.5) * w;
      sample(image, cx + u * cos - v * sin, cy + u * sin + v * cos, rgb);
      for (let c = 0; c < 3; c++) {
        data[c * width * REC_HEIGHT + y * width + x] = rgb[2 - c] / 127.5 - 1;
      }
    }
  }
  return { data, width, height: REC_HEIGHT };
};

// The reader's scores, one row a slice of the box, as text. Class 0 is "no
// letter here", and the class after the last letter is a space.
export const decode = (scores, classes, letters) => {
  let text = "";
  let sure = 0;
  let count = 0;
  let last = 0;
  for (let at = 0; at < scores.length; at += classes) {
    let best = 0;
    for (let c = 1; c < classes; c++) {
      if (scores[at + c] > scores[at + best]) best = c;
    }
    if (best && best !== last) {
      text += letters[best - 1] ?? " ";
      sure += scores[at + best];
      count += 1;
    }
    last = best;
  }
  return { text: text.trim(), score: count ? sure / count : 0 };
};
