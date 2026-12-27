import React, { useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  isValidAmount,
  isValidRate,
  parseNumberInput,
  toNumber,
} from "../../utils/calculatorUtils";

// A button until there is an amount, then its box, between before and after
const AddOnSection = ({
  value,
  onChange,
  addLabel,
  title,
  removeLabel,
  error,
  before,
  after,
  inputProps,
}) => {
  const [added, setAdded] = useState(false);
  const inputRef = useRef();
  const open = added || toNumber(value) !== 0;

  const add = () => {
    // Renders the box now, so a phone opens its keyboard within the tap
    flushSync(() => {
      setAdded(true);
      onChange("");
    });
    inputRef.current.focus();
  };

  const remove = () => {
    setAdded(false);
    onChange(0);
  };

  if (!open) {
    return (
      <div className="option discount-option">
        <button type="button" className="link-button" onClick={add}>
          {addLabel}
        </button>
      </div>
    );
  }

  return (
    <div className="option discount-option">
      <div className="money-line">
        <h3>{title}</h3>
        <button
          type="button"
          className="link-button"
          aria-label={removeLabel}
          onClick={remove}
        >
          Remove
        </button>
      </div>
      <div className="field-box percent-box">
        {before}
        <input
          ref={inputRef}
          type="number"
          aria-invalid={Boolean(error)}
          value={value}
          min="0"
          inputMode="decimal"
          onChange={(e) => {
            setAdded(true); // stays open while the box is retyped
            onChange(parseNumberInput(e.target.value));
          }}
          {...inputProps}
        />
        {after}
      </div>
      <p className="field-error" aria-live="polite">
        {error}
      </p>
    </div>
  );
};

export const DiscountSection = ({ discount, onChange }) => (
  <AddOnSection
    value={discount}
    onChange={onChange}
    addLabel="+ Add discount"
    title="Discount"
    error={
      discount === "" || isValidRate(discount)
        ? ""
        : "Enter a number from 0 to 100"
    }
    after={<span aria-hidden="true">%</span>}
    inputProps={{
      id: "discount-percentage",
      "aria-label": "Discount percent",
      max: "100",
      step: "1",
    }}
  />
);

export const FeeSection = ({ fees, onChange }) => (
  <AddOnSection
    value={fees}
    onChange={onChange}
    addLabel="+ Add fee"
    title="Fees"
    removeLabel="Remove fees"
    error={fees === "" || isValidAmount(fees) ? "" : "Enter 0 or more"}
    before={<span aria-hidden="true">$</span>}
    inputProps={{
      id: "fee-amount",
      "aria-label": "Fee amount",
      step: "0.01",
    }}
  />
);
