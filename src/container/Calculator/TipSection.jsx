import React, { useState } from "react";
import {
  calculatePercentageTip,
  parseNumberInput,
  toNumber,
} from "../../utils/calculatorUtils";
import { formatMoney } from "../../utils/money";
import {
  canChangeTipType,
  changeTipType,
  isPresetTip,
  TIP_PRESETS,
  tipError,
} from "../../utils/tip";
import UnitButtons from "./UnitButtons";

// Longer amounts wouldn't fit under a button on a small phone
const MAX_SHOWN = 99999.99;

// What a button's percentage comes to, or "" for none to show
const presetAmount = (subtotal, percent) => {
  const tip = calculatePercentageTip(subtotal, percent);
  return subtotal && Math.abs(tip) <= MAX_SHOWN ? formatMoney(tip) : "";
};

// Quick percentages, or any other tip typed in
const TipSection = ({ bill, amount, subtotal, onChange }) => {
  const [otherChosen, setOtherChosen] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [refused, setRefused] = useState(false);

  // Also open for a saved tip that no button stands for
  const other = otherChosen || (toNumber(bill.tip) !== 0 && !isPresetTip(bill));
  const isPercentage = bill.tipType === "percentage";
  const pressed = (percent) =>
    !other && isPercentage && toNumber(bill.tip) === percent;

  const choosePreset = (percent) => {
    const tip = pressed(percent) ? 0 : percent;
    setOtherChosen(false);
    onChange((prev) => ({ ...prev, tip, tipType: "percentage" }));
  };

  const chooseOther = () => {
    setOtherChosen(true);
    // With no tip yet, opens empty and in percent. An open box is left alone,
    // so a unit just picked stays.
    if (other || toNumber(bill.tip) !== 0) return;
    onChange((prev) => ({ ...prev, tip: "", tipType: "percentage" }));
  };

  const changeType = (tipType) => {
    setOtherChosen(true);
    setRefused(!canChangeTipType(bill, tipType));
    onChange((prev) => changeTipType(prev, tipType));
  };

  const error =
    tipError(bill) ||
    (refused && !canChangeTipType(bill, "percentage")
      ? "Add items to use a percentage"
      : "");

  return (
    <div className="option">
      <div className="money-line">
        <div className="tip-title">
          <h3>Tip</h3>
          <button
            type="button"
            className="help-button"
            aria-label="Tip help"
            aria-expanded={showHelp}
            onClick={() => setShowHelp((shown) => !shown)}
          >
            <span aria-hidden="true">?</span>
          </button>
        </div>
        <span>{formatMoney(amount)}</span>
      </div>
      {showHelp && (
        <p className="note">
          A percentage tip is worked out on the subtotal, before any discount or
          tax.
        </p>
      )}
      <div className="tip-choices">
        {TIP_PRESETS.map((percent) => {
          const dollars = presetAmount(subtotal, percent);
          return (
            <button
              key={percent}
              type="button"
              aria-label={dollars ? `${percent}%, ${dollars}` : undefined}
              aria-pressed={pressed(percent)}
              onClick={() => choosePreset(percent)}
            >
              {percent}%
              {dollars && <span className="tip-dollars">{dollars}</span>}
            </button>
          );
        })}
        <button type="button" aria-pressed={other} onClick={chooseOther}>
          Other
        </button>
      </div>
      {other && (
        <div className="field-box amount-box tip-box">
          <input
            id="tip"
            type="number"
            aria-label={isPercentage ? "Tip percent" : "Tip amount"}
            aria-invalid={Boolean(tipError(bill))}
            value={bill.tip}
            min="0"
            step="0.01"
            inputMode="decimal"
            onChange={(e) => {
              const tip = parseNumberInput(e.target.value);
              setOtherChosen(true); // stays open whatever is typed
              onChange((prev) => ({ ...prev, tip }));
            }}
          />
          <UnitButtons type={bill.tipType} label="Tip" onChange={changeType} />
        </div>
      )}
      <p className="field-error" aria-live="polite">
        {error}
      </p>
    </div>
  );
};

export default TipSection;
