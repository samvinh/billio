// Tax as a percentage, with estimates by state, or as the amount in dollars.
// Every function returns new values and changes nothing.
import { STATE_TAX_RATES } from "../config/stateTaxRates";
import {
  calculateBill,
  isValidAmount,
  isValidRate,
  parseNumberInput,
  toNumber,
} from "./calculatorUtils";

export const isStateCode = (code) =>
  Object.prototype.hasOwnProperty.call(STATE_TAX_RATES, code);

export const stateName = (code) =>
  isStateCode(code) ? STATE_TAX_RATES[code].name : "";

export const hasSavedRate = ({ taxState, savedTaxRates }) =>
  Object.prototype.hasOwnProperty.call(savedTaxRates, taxState);

// The person's own rate for a state, or else the average
const fillFromState = (code, savedTaxRates) => {
  const saved = hasSavedRate({ taxState: code, savedTaxRates });
  return {
    taxPercentage: saved ? savedTaxRates[code] : STATE_TAX_RATES[code].rate,
    taxPercentEstimated: !saved,
  };
};

// Save a finished rate for the state it was typed under. pendingRateState is
// set by typing and never stored. Called when the field is left or Enter is
// pressed, and first thing by whatever would replace the percent.
export const rememberRate = (bill) => {
  const { pendingRateState: code, taxPercentage, savedTaxRates } = bill;
  if (!code) return bill;
  return {
    ...bill,
    pendingRateState: "",
    savedTaxRates: isValidRate(taxPercentage)
      ? { ...savedTaxRates, [code]: taxPercentage }
      : savedTaxRates,
  };
};

// The blank choice keeps the percent, and whether it was an estimate
export const chooseState = (bill, code) => {
  const next = rememberRate(bill);
  return isStateCode(code)
    ? {
        ...next,
        taxState: code,
        ...fillFromState(code, next.savedTaxRates),
      }
    : { ...next, taxState: "" };
};

// Typing changes only this bill. The rate is remembered once they're done.
export const typeTaxPercentage = (bill, text) => ({
  ...bill,
  taxPercentage: parseNumberInput(text),
  taxPercentEstimated: false,
  pendingRateState: bill.taxState,
});

export const typeTaxAmount = (bill, text) => ({
  ...bill,
  taxAmount: parseNumberInput(text),
});

// Forget their rate for the chosen state, finished or not, and go back to the
// average
export const restoreAverage = (bill) => {
  const { [bill.taxState]: removed, ...savedTaxRates } = bill.savedTaxRates;
  return chooseState(
    { ...bill, savedTaxRates, pendingRateState: "" },
    bill.taxState
  );
};

// Whether there is a rate of their own to drop
export const canUseAverage = (bill) =>
  bill.taxType !== "absolute" &&
  isStateCode(bill.taxState) &&
  !isTaxEstimated(bill) &&
  (hasSavedRate(bill) ||
    bill.taxPercentage !== STATE_TAX_RATES[bill.taxState].rate);

// Dollars start at the current tax, so the total doesn't move. The percent,
// state and estimate are left alone for switching back.
export const changeTaxType = (bill, taxType) => {
  if (taxType === bill.taxType) return bill;
  const next = { ...rememberRate(bill), taxType };
  if (taxType !== "absolute") return next;
  const { tax } = calculateBill(bill.rowData, bill);
  return { ...next, taxAmount: Math.max(tax, 0) };
};

export const isTaxEstimated = ({ taxType, taxPercentEstimated }) =>
  taxType !== "absolute" && taxPercentEstimated === true;

// The line under the tax field
export const taxNote = (bill) => {
  if (bill.taxType === "absolute") return "Exact amount from the receipt";
  const { taxState, taxPercentage, savedTaxRates, pendingRateState } = bill;
  if (!taxState) return "Pick a state or type a rate";
  if (isTaxEstimated(bill)) return "Estimated from the state average";
  const isSaved =
    !pendingRateState &&
    hasSavedRate(bill) &&
    savedTaxRates[taxState] === taxPercentage;
  return `Your ${isSaved ? "saved " : ""}rate for ${stateName(taxState)}`;
};

// What's wrong with the tax field, or "". An unusable entry counts as 0.
export const taxError = ({ taxType, taxPercentage, taxAmount }) => {
  if (taxType === "absolute") {
    return isValidAmount(taxAmount) ? "" : "Enter 0 or more";
  }
  return isValidRate(taxPercentage) ? "" : "Enter a number from 0 to 100";
};

// Saved rates that aren't a known state and a percent are dropped
const parseSavedRates = (text) => {
  let saved;
  try {
    saved = JSON.parse(text);
  } catch {
    return {};
  }
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};
  return Object.fromEntries(
    Object.entries(saved).filter(
      ([code, rate]) => isStateCode(code) && isValidRate(rate)
    )
  );
};

// The saved tax values, with safe fallbacks. Bills saved before there were
// states have only taxPercentage.
export const parseSavedTax = (read) => {
  const percentage = toNumber(read("taxPercentage"));
  const amount = toNumber(read("taxAmount"));
  const code = read("taxState");
  return {
    taxType: read("taxType") === "absolute" ? "absolute" : "percentage",
    taxPercentage: isValidRate(percentage) ? percentage : 0,
    taxAmount: isValidAmount(amount) ? amount : 0,
    taxState: isStateCode(code) ? code : "",
    savedTaxRates: parseSavedRates(read("savedTaxRates")),
    taxPercentEstimated:
      isValidRate(percentage) && read("taxPercentEstimated") === "true",
  };
};

// Tax after Clear All: the chosen state's rate, or 0 with no state
export const clearedTax = (bill) => {
  const { taxState, savedTaxRates } = rememberRate(bill);
  return {
    taxState,
    savedTaxRates,
    pendingRateState: "",
    ...(taxState
      ? fillFromState(taxState, savedTaxRates)
      : { taxPercentage: 0, taxPercentEstimated: false }),
  };
};
