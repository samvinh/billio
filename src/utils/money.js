// The most the receipt reader and review will take for money: $1,000,000
export const MAX_RECEIPT_CENTS = 100000000;

export const nearestCents = (dollars) => Math.round(dollars * 100);

export const sum = (numbers) => numbers.reduce((total, n) => total + n, 0);

// Dollars as text: -$5.00 rather than $-5.00, and never -$0.00
export const formatMoney = (dollars) => {
  const cents = nearestCents(dollars);
  return `${cents < 0 ? "-" : ""}$${(Math.abs(cents) / 100).toFixed(2)}`;
};
