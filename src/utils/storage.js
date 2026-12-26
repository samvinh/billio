// localStorage can throw when it's full or blocked. The app keeps working,
// it just doesn't save.
export const readItem = (key) => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

export const writeItem = (key, value) => {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // not saved
  }
};

// The open bill's own keys. Saved bills and preferences are not among them.
const BILL_KEYS = [
  "billName",
  "rowData",
  "people",
  "contributors",
  "discountPercentage",
  "taxPercentage",
  "taxType",
  "taxAmount",
  "taxPercentEstimated",
  "tip",
  "tipType",
  "fees",
  "splitDivisor",
  "splitMode",
  "copyStamp",
];

export const clearStorage = () => {
  try {
    BILL_KEYS.forEach((key) => window.localStorage.removeItem(key));
  } catch {
    // nothing to clear
  }
};
