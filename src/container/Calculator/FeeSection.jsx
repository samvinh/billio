import React, { useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  isValidAmount,
  parseNumberInput,
  toNumber,
} from "../../utils/calculatorUtils";

// A button until there is a fee, then its dollar box
const FeeSection = ({ fees, onChange }) => {
  const [added, setAdded] = useState(false);
  const inputRef = useRef();
  const open = added || toNumber(fees) !== 0;
  const error = fees === "" || isValidAmount(fees) ? "" : "Enter 0 or more";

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
          + Add fee
        </button>
      </div>
    );
  }

  return (
    <div className="option discount-option">
      <div className="money-line">
        <h3>Fees</h3>
        <button
          type="button"
          className="link-button"
          aria-label="Remove fees"
          onClick={remove}
        >
          Remove
        </button>
      </div>
      <div className="field-box percent-box">
        <span aria-hidden="true">$</span>
        <input
          ref={inputRef}
          id="fee-amount"
          type="number"
          aria-label="Fee amount"
          aria-invalid={Boolean(error)}
          value={fees}
          min="0"
          step="0.01"
          inputMode="decimal"
          onChange={(e) => {
            setAdded(true); // stays open while the box is retyped
            onChange(parseNumberInput(e.target.value));
          }}
        />
      </div>
      <p className="field-error" aria-live="polite">
        {error}
      </p>
    </div>
  );
};

export default FeeSection;
