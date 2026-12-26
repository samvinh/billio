// The split as plain text for a group chat, with the same figures as the screen
import { billTitle } from "./billPdfName";
import {
  calculateBill,
  calculateSplitShares,
  describeShare,
  toNumber,
} from "./calculatorUtils";
import { formatMoney } from "./money";
import { evenSplitCount } from "./people";
import { summarizeSplit } from "./splitView";
import { isTaxEstimated } from "./tax";

// "Split 4 ways: $35.20 each", or who pays what when the cents don't divide
const evenLine = (total, ways) => {
  const shares = calculateSplitShares(total, ways);
  if (!shares.length) return "";
  const who =
    shares.length === 1
      ? `${formatMoney(shares[0].amount)} each`
      : shares
          .map((share) => describeShare(share).replace("$-", "-$"))
          .join(", ");
  return `Split ${ways} ways: ${who}`;
};

const included = (bill, { tax, tip, fees }) => {
  const parts = [
    tax && (isTaxEstimated(bill) ? "estimated tax" : "tax"),
    tip && "tip",
    fees && "fees",
  ].filter(Boolean);
  if (!parts.length) return [];
  const last = parts.pop();
  const list = parts.length ? `${parts.join(", ")} and ${last}` : last;
  return [`Includes ${list}`];
};

// "" when there is nothing to split
export const splitMessage = (bill) => {
  const { billName, people = [], rowData = [], splitMode } = bill;
  const amounts = calculateBill(rowData, bill);
  if (!amounts.total) return "";

  let lines;
  if (people.length >= 2) {
    const split = { rowData, people, bill: amounts, splitMode };
    lines = summarizeSplit(split).shares.map(
      ({ name, total }) => `${name} ${formatMoney(total)}`
    );
  } else {
    const ways = evenSplitCount(people, toNumber(bill.splitDivisor, 1));
    lines = ways > 1 ? [evenLine(amounts.total, ways)].filter(Boolean) : [];
  }
  if (!lines.length) return "";

  return [
    `${billTitle(billName, people)}: ${formatMoney(amounts.total)}`,
    ...lines,
    ...included(bill, amounts),
  ].join("\n");
};
