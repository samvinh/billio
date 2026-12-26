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

export const clearStorage = () => {
  try {
    window.localStorage.clear();
  } catch {
    // nothing to clear
  }
};
