import React, { useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  isValidRate,
  parseNumberInput,
  toNumber,
} from "../../utils/calculatorUtils";

// A button until there is a discount, then its percent box
const DiscountSection = ({ discount, onChange }) => {
  const [added, setAdded] = useState(false);
  const inputRef = useRef();
  const open = added || toNumber(discount) !== 0;
  const error =
    discount === "" || isValidRate(discount)
      ? ""
      : "Enter a number from 0 to 100";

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
          + Add discount
        </button>
      </div>
    );
  }

  return (
    <div className="option discount-option">
      <div className="money-line">
        <h3>Discount</h3>
        <button type="button" className="link-button" onClick={remove}>
          Remove
        </button>
      </div>
      <div className="field-box percent-box">
        <input
          ref={inputRef}
          id="discount-percentage"
          type="number"
          aria-label="Discount percent"
          aria-invalid={Boolean(error)}
          value={discount}
          min="0"
          max="100"
          step="1"
          inputMode="decimal"
          onChange={(e) => {
            setAdded(true); // stays open while the box is retyped
            onChange(parseNumberInput(e.target.value));
          }}
        />
        <span aria-hidden="true">%</span>
      </div>
      <p className="field-error" aria-live="polite">
        {error}
      </p>
    </div>
  );
};

export default DiscountSection;
