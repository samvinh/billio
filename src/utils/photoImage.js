// A photo file as pixels, the right way up and at a size the reader handles well

const LARGEST = 2000;
const SMALLEST = 1200;

// An <img> turns the picture the way the camera held it
const decodeFile = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const picture = new Image();
    const done = (settle, value) => {
      URL.revokeObjectURL(url);
      settle(value);
    };
    picture.onload = () => done(resolve, picture);
    picture.onerror = () => done(reject, new Error("Not a picture"));
    picture.src = url;
  });

// Very large photos are shrunk and very small ones enlarged
export const scaleFor = (width, height) => {
  const side = Math.max(width, height);
  return Math.min(Math.max(side, SMALLEST), LARGEST) / side;
};

export const loadImage = async (file) => {
  const picture = await decodeFile(file);
  const { naturalWidth, naturalHeight } = picture;
  if (!naturalWidth || !naturalHeight) throw new Error("Empty picture");
  const scale = scaleFor(naturalWidth, naturalHeight);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(naturalWidth * scale);
  canvas.height = Math.round(naturalHeight * scale);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.imageSmoothingQuality = "high";
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(picture, 0, 0, canvas.width, canvas.height);
  const { width, height, data } = context.getImageData(
    0,
    0,
    canvas.width,
    canvas.height
  );
  // Gives the canvas memory back at once, which iPhones are short of
  canvas.width = 0;
  canvas.height = 0;
  return { width, height, data };
};
