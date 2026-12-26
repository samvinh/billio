// Dollars as text: -$5.00 rather than $-5.00, and never -$0.00
export const formatMoney = (dollars) => {
  const cents = Math.round(dollars * 100);
  return `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toFixed(2)}`;
};
