import { parseSavedNames, rememberNames } from "./nameSuggestions";
import { readItem, writeItem } from "./storage";

// Item names used before, kept on this device and through Clear all
export const PAST_NAMES_KEY = "pastNames";

export const readPastNames = () => parseSavedNames(readItem(PAST_NAMES_KEY));

// Only for rows as the grid has saved them, never text still being typed
export const savePastNames = (rows) => {
  const names = rememberNames(readPastNames(), rows, Date.now());
  writeItem(PAST_NAMES_KEY, JSON.stringify(names));
};
