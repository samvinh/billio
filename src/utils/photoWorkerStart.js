// Apart from the rest because Jest can't read import.meta
export const startWorker = () =>
  new Worker(new URL("./photoWorker.js", import.meta.url));
