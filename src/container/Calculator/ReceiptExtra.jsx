import React from "react";
import Button from "@mui/material/Button";
import { formatMoney } from "../../utils/money";
import { isTaxEstimated } from "../../utils/tax";
import { formatPercent } from "./percent";
import { isReturn, selectOnTap } from "./ReceiptLine";

// The bill's own tax, tip or discount, in a few words
const describe = (name, bill) => {
  if (name === "discount") {
    return formatPercent(Math.min(Number(bill.discountPercentage), 100));
  }
  if (name === "fees") return formatMoney(Number(bill.fees));
  if (name === "tip") {
    return bill.tipType === "percentage"
      ? formatPercent(bill.tip)
      : formatMoney(Number(bill.tip));
  }
  if (bill.taxType === "absolute") return formatMoney(Number(bill.taxAmount));
  return `${formatPercent(bill.taxPercentage)}${
    isTaxEstimated(bill) ? " estimated" : ""
  }`;
};

// The receipt's discount, tax, fees or tip: a button until there is one. A
// null value means there is none. canReplace: the bill already has its own.
const ReceiptExtra = ({
  name,
  label,
  added,
  value,
  error,
  feeNames,
  bill,
  canReplace,
  kept,
  onAdd,
  onChange,
  onKeep,
}) => {
  if (value === null) {
    return (
      <div className="extra">
        <Button className="extra-button add-extra" onClick={onAdd}>
          + Add {added}
        </Button>
      </div>
    );
  }

  return (
    <div className="extra">
      <div className="extra-line">
        <label htmlFor={`receipt-${name}`}>{label}</label>
        <span aria-hidden="true">{name === "discount" ? "−$" : "$"}</span>
        <input
          id={`receipt-${name}`}
          className="text-box"
          value={value}
          inputMode="decimal"
          placeholder="0.00"
          autoComplete="off"
          enterKeyHint="done"
          {...selectOnTap}
          onKeyDown={(e) => {
            if (isReturn(e)) e.target.blur();
          }}
          aria-invalid={Boolean(error)}
          onChange={(e) => onChange(e.target.value)}
        />
        <Button
          className="extra-button"
          aria-label={`Remove ${label.toLowerCase()}`}
          onClick={() => onChange(null)}
        >
          Remove
        </Button>
      </div>
      {error && <p className="field-error">Enter an amount, 0 or more.</p>}
      {name === "fees" && feeNames.length > 0 && (
        <p className="note fee-names">{feeNames.join(", ")}</p>
      )}
      {canReplace && (
        <div className="replace">
          <p className="note">
            {kept
              ? `Your bill's ${name} (${describe(name, bill)}) ${
                  name === "fees"
                    ? "stay. These aren't"
                    : "stays. This one isn't"
                } added.`
              : `Replaces your bill's ${name} (${describe(name, bill)}).`}
          </p>
          <label>
            <input
              type="checkbox"
              checked={Boolean(kept)}
              onChange={(e) => onKeep(e.target.checked)}
            />
            Keep my bill's {name}
          </label>
        </div>
      )}
    </div>
  );
};

export default ReceiptExtra;
