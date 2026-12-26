import React from "react";
import { STATE_TAX_RATES } from "../../config/stateTaxRates";
import { formatMoney } from "../../utils/money";
import { canUseAverage, stateName, taxError, taxNote } from "../../utils/tax";
import UnitButtons from "./UnitButtons";

// Tax as a percentage or in dollars, and the state to estimate it from
const TaxSection = ({
  bill,
  amount,
  onTypeChange,
  onStateChange,
  onPercentageChange,
  onAmountChange,
  onRateDone,
  onUseAverage,
}) => {
  const isPercentage = bill.taxType !== "absolute";
  const error = taxError(bill);
  // Room for the chosen name, at about 8.4px a letter. The tax box moves below
  // when both don't fit.
  const name = stateName(bill.taxState) || "State";
  const nameWidth = Math.round(name.length * 8.4) + 42;

  return (
    <div className="option">
      <div className="money-line">
        <h3>Tax</h3>
        <span>{formatMoney(amount)}</span>
      </div>
      <div className="tax-boxes">
        {isPercentage && (
          <div className="field-box state-box" style={{ flexBasis: nameWidth }}>
            <select
              id="tax-state"
              aria-label="State"
              value={bill.taxState}
              onChange={(e) => onStateChange(e.target.value)}
            >
              <option value="">State</option>
              {Object.entries(STATE_TAX_RATES).map(([code, { name }]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="field-box amount-box">
          <input
            id={isPercentage ? "tax-percentage" : "tax-amount"}
            key={bill.taxType}
            value={isPercentage ? bill.taxPercentage : bill.taxAmount}
            type="number"
            aria-label={isPercentage ? "Tax percent" : "Tax amount"}
            aria-invalid={Boolean(error)}
            min="0"
            max={isPercentage ? 100 : undefined}
            step={isPercentage ? "1" : "0.01"}
            inputMode="decimal"
            onChange={(e) =>
              (isPercentage ? onPercentageChange : onAmountChange)(
                e.target.value
              )
            }
            onBlur={isPercentage ? onRateDone : undefined}
            onKeyDown={(e) => {
              if (isPercentage && e.key === "Enter") onRateDone();
            }}
          />
          <UnitButtons
            type={bill.taxType}
            label="Tax"
            onChange={onTypeChange}
          />
        </div>
      </div>
      <div className="note-line">
        <p className="note">{taxNote(bill)}</p>
        {canUseAverage(bill) && (
          <button
            type="button"
            className="link-button"
            // Keeps the field focused, so the button can't move under the tap
            onMouseDown={(e) => e.preventDefault()}
            onClick={onUseAverage}
          >
            Use average
          </button>
        )}
      </div>
      <p className="field-error" aria-live="polite">
        {error}
      </p>
    </div>
  );
};

export default TaxSection;
