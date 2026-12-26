// The tip as a percentage or in dollars. Every function returns new values and
// changes nothing.
import { calculateBill, isValidAmount, toNumber } from "./calculatorUtils";

export const TIP_PRESETS = [15, 18, 20];

export const isPresetTip = ({ tip, tipType }) =>
  tipType === "percentage" && TIP_PRESETS.includes(toNumber(tip));

// A dollar tip can't be a percentage of nothing
export const canChangeTipType = (bill, tipType) =>
  tipType !== "percentage" ||
  bill.tipType === "percentage" ||
  toNumber(bill.tip) === 0 ||
  calculateBill(bill.rowData, bill).subtotal > 0;

// Dollars keep the tip as it is. A percentage is the nearest hundredth.
export const changeTipType = (bill, tipType) => {
  if (tipType === bill.tipType || !canChangeTipType(bill, tipType)) return bill;
  if (toNumber(bill.tip) === 0) return { ...bill, tipType };
  const { subtotal, tip } = calculateBill(bill.rowData, bill);
  if (tipType === "absolute") return { ...bill, tipType, tip };
  // Trimmed first, to drop float error
  const hundredths = Number(((tip * 10000) / subtotal).toPrecision(15));
  return { ...bill, tipType, tip: Math.round(hundredths) / 100 };
};

// What's wrong with the tip field, or "". An empty one is fine.
export const tipError = ({ tip }) =>
  tip === "" || isValidAmount(toNumber(tip)) ? "" : "Enter 0 or more";
