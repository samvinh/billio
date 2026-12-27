import React from "react";
import ClearIcon from "@mui/icons-material/Clear";
// Tapping a box selects what's in it, so typing replaces it. The click that
// follows would drop the selection, so it is made again then.
export const selectOnTap = {
  onFocus: (e) => {
    e.target.select();
    e.target.dataset.fresh = "true";
  },
  onClick: (e) => {
    if (e.target.dataset.fresh) e.target.select();
    delete e.target.dataset.fresh;
  },
};

// Return, but not while choosing a word
export const isReturn = (e) =>
  e.key === "Enter" && !e.nativeEvent.isComposing && e.keyCode !== 229;

// One line of the receipt
const ReceiptLine = ({
  item,
  number,
  errors,
  noPrice,
  noName,
  onChange,
  onRemove,
  onReturn,
  onTotalFocus,
  last,
}) => {
  const label = `Item ${number}`;
  const qtyError = errors[`${item.key}.qty`];
  const totalError = errors[`${item.key}.total`];
  const nameNote = noName ? `receipt-noname-${item.key}` : undefined;
  const priceNote = noPrice ? `receipt-noprice-${item.key}` : undefined;
  const box = (field, name, props) => (
    <input
      className={`text-box line-${field}`}
      aria-label={`${label} ${name}`}
      value={item[field]}
      autoComplete="off"
      enterKeyHint="next"
      onChange={(e) => onChange({ [field]: e.target.value })}
      onKeyDown={onReturn}
      {...selectOnTap}
      {...props}
    />
  );

  return (
    <li className="receipt-line">
      {box("qty", "quantity", {
        inputMode: "numeric",
        "aria-invalid": Boolean(qtyError),
      })}
      {/* Wraps like the names in the list; the span's copy sets the height */}
      <span className="line-name" data-value={item.name}>
        <textarea
          className="text-box"
          aria-label={`${label} name`}
          aria-invalid={noName}
          aria-describedby={nameNote}
          rows={1}
          value={item.name}
          placeholder="Item name"
          autoCapitalize="words"
          autoComplete="off"
          enterKeyHint="next"
          onChange={(e) =>
            onChange({ name: e.target.value.replace(/\n/g, " ") })
          }
          onKeyDown={onReturn}
          {...selectOnTap}
        />
      </span>
      {box("total", "total", {
        inputMode: "decimal",
        placeholder: "0.00",
        "aria-invalid": Boolean(totalError) || noPrice,
        "aria-describedby": priceNote,
        enterKeyHint: last ? "done" : "next",
        onFocus: (e) => {
          selectOnTap.onFocus(e);
          onTotalFocus(true);
        },
        onBlur: () => onTotalFocus(false),
      })}
      <button
        type="button"
        className="line-remove"
        aria-label={`Remove item ${number}${item.name ? `, ${item.name}` : ""}`}
        onClick={onRemove}
      >
        <ClearIcon fontSize="small" />
      </button>
      {noName && (
        <p id={nameNote} className="field-error is-name">
          Name missing
        </p>
      )}
      {noPrice && (
        <p id={priceNote} className="field-error is-price">
          Price missing
        </p>
      )}
      {(qtyError || totalError) && (
        <p className="field-error">
          {qtyError && "Quantity: a whole number from 1. "}
          {totalError && "Total: an amount like 12.50."}
        </p>
      )}
    </li>
  );
};

export default ReceiptLine;
