// A row nothing has been done to since it was added
export const isUntouched = ({ name, price, qty, sharedBy }) =>
  !String(name ?? "").trim() &&
  Number(price) === 0 &&
  Number(qty) === 1 &&
  !sharedBy?.length;
