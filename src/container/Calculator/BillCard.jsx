import React from "react";
import Collapse from "@mui/material/Collapse";
import { isValidRate, toNumber } from "../../utils/calculatorUtils";
import { formatMoney } from "../../utils/money";
import {
  changeTaxType,
  chooseState,
  isTaxEstimated,
  rememberRate,
  restoreAverage,
  typeTaxAmount,
  typeTaxPercentage,
} from "../../utils/tax";
import DiscountSection from "./DiscountSection";
import FeeSection from "./FeeSection";
import PeopleCount from "./PeopleCount";
import TaxSection from "./TaxSection";
import TipSection from "./TipSection";
import Totals from "./Totals";
import { formatPercent } from "./percent";

// The one line that stands for the folded controls
const summarize = (bill, { tax, tip, fees }) => {
  const dollarTax = bill.taxType === "absolute";
  const dollarTip = bill.tipType !== "percentage";
  const rate = isValidRate(bill.taxPercentage) ? bill.taxPercentage : 0;
  const discount = Math.min(toNumber(bill.discountPercentage), 100);
  const hasTax = dollarTax ? tax !== 0 : rate !== 0;
  const hasTip = dollarTip ? tip !== 0 : toNumber(bill.tip) !== 0;
  if (!hasTax && !hasTip && !(discount > 0) && !fees) {
    return "No tax or tip yet";
  }

  const taxText = dollarTax
    ? formatMoney(tax)
    : `${formatPercent(rate)}${isTaxEstimated(bill) ? " est." : ""}`;
  const tipText = dollarTip ? formatMoney(tip) : formatPercent(bill.tip);
  return [
    `Tax ${taxText}`,
    `Tip ${tipText}`,
    ...(fees ? [`Fees ${formatMoney(fees)}`] : []),
    ...(discount > 0 ? [`${formatPercent(discount)} off`] : []),
  ].join(" · ");
};

// Tax, tip and discount, which fold away, over the totals, which don't.
// onChange takes a function from the latest bill to the next one.
const BillCard = ({
  bill,
  amounts,
  open,
  onToggle,
  splitDivisor,
  shares,
  onChange,
  textSplit,
}) => {
  const set = (name) => (value) =>
    onChange((prev) => ({ ...prev, [name]: value }));
  // Apply one of the tax functions
  const updateTax = (change, value) =>
    onChange((prev) => change(prev, value));

  return (
    <section className="card bill-card" aria-labelledby="bill-card-title">
      <h2 className="card-title">
        <button
          type="button"
          className="fold-button"
          aria-expanded={open}
          aria-labelledby="bill-card-title"
          aria-describedby="bill-card-summary"
          onClick={onToggle}
        >
          <span>
            <span id="bill-card-title">Tax, tip and discount</span>
            <span id="bill-card-summary" className="note">
              {summarize(bill, amounts)}
            </span>
          </span>
          <span className="chevron" aria-hidden="true" />
        </button>
      </h2>
      <Collapse in={open}>
        {/* Keyed so Clear All closes what was opened */}
        <div className="bill-controls" key={bill.clearCount}>
          <TaxSection
            bill={bill}
            amount={amounts.tax}
            onTypeChange={(taxType) => updateTax(changeTaxType, taxType)}
            onStateChange={(code) => updateTax(chooseState, code)}
            onPercentageChange={(text) => updateTax(typeTaxPercentage, text)}
            onAmountChange={(text) => updateTax(typeTaxAmount, text)}
            onRateDone={() => updateTax(rememberRate)}
            onUseAverage={() => updateTax(restoreAverage)}
          />
          <TipSection
            bill={bill}
            amount={amounts.tip}
            subtotal={amounts.subtotal}
            onChange={onChange}
          />
          <DiscountSection
            discount={bill.discountPercentage}
            onChange={set("discountPercentage")}
          />
          <FeeSection fees={bill.fees} onChange={set("fees")} />
          {bill.people.length < 2 && (
            <PeopleCount
              count={toNumber(bill.splitDivisor, 1)}
              onChange={set("splitDivisor")}
            />
          )}
        </div>
      </Collapse>
      <Totals
        bill={bill}
        amounts={amounts}
        splitDivisor={splitDivisor}
        shares={shares}
      />
      {textSplit}
    </section>
  );
};

export default BillCard;
