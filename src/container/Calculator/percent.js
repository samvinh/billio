import { isValidAmount, toNumber } from "../../utils/calculatorUtils";

// "9.03%", "20%". Anything too odd to round is shown as it is.
export const formatPercent = (value) => {
  const number = toNumber(value);
  const rounded = isValidAmount(Math.abs(number))
    ? Math.sign(number) * (Math.round(Math.abs(number) * 100) / 100)
    : number;
  return `${rounded}%`;
};
