import React from "react";
import { toNumber } from "../../utils/calculatorUtils";
import { formatMoney } from "../../utils/money";
import { isTaxEstimated } from "../../utils/tax";
import { formatPercent } from "./percent";

const Line = ({ label, amount, className = "" }) => (
  <div className={`money-line ${className}`}>
    <span>{label}</span>
    <span>{formatMoney(amount)}</span>
  </div>
);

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
      <Line label="Subtotal" amount={subtotal} />
      {discount > 0 && (
        <Line
          label={`Discount, ${formatPercent(
            Math.min(toNumber(bill.discountPercentage), 100)
          )}`}
          amount={-discount}
        />
      )}
      <Line label={taxLabel} amount={tax} />
      {fees !== 0 && <Line label="Fees" amount={fees} />}
      <Line label={tipLabel} amount={tip} />
      <Line label="Total" amount={total} className="grand-total" />
      {shares.length === 1 && <Line label={split} amount={shares[0].amount} />}
      {shares.length > 1 && (
        <>
          <div className="money-line">
            <span>{split}</span>
          </div>
          {shares.map(({ people, amount }) => (
            <Line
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
