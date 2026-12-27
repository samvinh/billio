import React from "react";
import { toNumber } from "../../utils/calculatorUtils";
import { isTaxEstimated } from "../../utils/tax";
import MoneyLine from "./MoneyLine";
import { formatPercent } from "./percent";

// The bill line by line, and each way's amount when it is split by number
const Totals = ({ bill, amounts, splitDivisor, shares }) => {
  const { subtotal, discount, tax, fees, tip, total } = amounts;
  const taxLabel =
    bill.taxType === "absolute"
      ? "Tax"
      : isTaxEstimated(bill)
      ? "Tax, estimated"
      : `Tax, ${formatPercent(bill.taxPercentage)}`;
  const tipLabel =
    bill.tipType === "percentage" && toNumber(bill.tip) !== 0
      ? `Tip, ${formatPercent(bill.tip)}`
      : "Tip";
  const split = `Split ${splitDivisor}-ways`;

  return (
    <div className="totals">
      <MoneyLine label="Subtotal" amount={subtotal} />
      {discount > 0 && (
        <MoneyLine
          label={`Discount, ${formatPercent(
            Math.min(toNumber(bill.discountPercentage), 100)
          )}`}
          amount={-discount}
        />
      )}
      <MoneyLine label={taxLabel} amount={tax} />
      {fees !== 0 && <MoneyLine label="Fees" amount={fees} />}
      <MoneyLine label={tipLabel} amount={tip} />
      <MoneyLine label="Total" amount={total} className="grand-total" />
      {shares.length === 1 && (
        <MoneyLine label={split} amount={shares[0].amount} />
      )}
      {shares.length > 1 && (
        <>
          <div className="money-line">
            <span>{split}</span>
          </div>
          {shares.map(({ people, amount }) => (
            <MoneyLine
              key={amount}
              label={`${people} ${people === 1 ? "pays" : "pay"}`}
              amount={amount}
            />
          ))}
        </>
      )}
    </div>
  );
};

export default Totals;
