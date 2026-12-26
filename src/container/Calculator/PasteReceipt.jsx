import React, { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import useMediaQuery from "@mui/material/useMediaQuery";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ClearIcon from "@mui/icons-material/Clear";
import InfoIcon from "@mui/icons-material/InfoOutlined";
import WarningIcon from "@mui/icons-material/Warning";
import { parseReceipt } from "../../utils/parseReceipt";
import {
  billHas,
  createDraft,
  draftLine,
  planReceipt,
  readDraft,
} from "../../utils/receiptReview";
import { formatMoney } from "../../utils/money";
import { isTaxEstimated } from "../../utils/tax";
import { formatPercent } from "./percent";
import { useFitViewport } from "./useFitViewport";
import { usePhotoRead } from "./usePhotoRead";
import PhotoScreen from "./PhotoScreen";
import "./PasteReceipt.css";

// Name, label, and what its add button says
const EXTRAS = [
  ["discount", "Discount", "discount"],
  ["tax", "Tax", "tax"],
  ["fees", "Fees", "fee"],
  ["tip", "Tip", "tip"],
];

// One calm line over the lines: the most important of the reader's doubts
const DOUBTS = {
  "prices-unmatched":
    "Some prices may be next to the wrong items. Fix any that are off.",
  "sums-dont-match":
    "This doesn't quite match your receipt yet. Check the prices, tax and tip.",
  "no-total": "No total found, so check the prices against your receipt.",
  "too-long": "Only the first part of the text was read.",
};

const leadLine = (problems) => {
  if (problems.length === 0) {
    return "Fix anything that's off, then add it to your bill.";
  }
  const code = Object.keys(DOUBTS).find((known) => problems.includes(known));
  return DOUBTS[code] || "Check this against your receipt.";
};

// Tapping a box selects what's in it, so typing replaces it. The click that
// follows would drop the selection, so it is made again then.
const selectOnTap = {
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
const isReturn = (e) =>
  e.key === "Enter" && !e.nativeEvent.isComposing && e.keyCode !== 229;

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

const Amount = ({ cents }) => <strong>{formatMoney(cents / 100)}</strong>;

// How the lines, tax, tip and discount compare with the receipt's total. It
// helps while correcting, and never says that all is right.
const SumCheck = ({ draft, values }) => {
  const { sumCents } = values;
  const difference = draft.total === null ? null : sumCents - draft.total;
  const itemCents = values.lines.reduce((sum, line) => sum + line.cents, 0);
  // A check mark only when the reader had no doubts either
  const ticked = difference === 0 && draft.problems.length === 0;
  const Icon = ticked ? CheckCircleIcon : InfoIcon;

  return (
    <div className="sum-check" role="status">
      <Icon
        aria-hidden="true"
        fontSize="small"
        className={ticked ? "is-ticked" : undefined}
      />
      <div>
        {difference === null && (
          <p>
            No total was found on the receipt. This comes to{" "}
            <Amount cents={sumCents} />.
          </p>
        )}
        {difference === 0 && (
          <p>
            Matches the receipt's total: <Amount cents={sumCents} />
          </p>
        )}
        {Boolean(difference) && (
          <>
            <p>
              Items come to <Amount cents={sumCents} />, but the receipt says{" "}
              <Amount cents={draft.total} />
            </p>
            <p className="sum-detail">
              {formatMoney(Math.abs(difference) / 100)}{" "}
              {difference > 0 ? "more" : "less"} than the receipt
              {(values.tax || values.tip || values.discount || values.fees) &&
                `, counting tax, ${
                  values.fees ? "fees, " : ""
                }tip and discount`}
              .
            </p>
          </>
        )}
        {/* Helps to find which part is off */}
        {difference !== 0 &&
          draft.subtotal !== null &&
          // Some receipts count their fees in the subtotal
          draft.subtotal !== itemCents &&
          draft.subtotal !== itemCents + (values.fees || 0) && (
            <p className="sum-detail is-hint">
              The lines add to {formatMoney(itemCents / 100)}; the receipt's
              subtotal is {formatMoney(draft.subtotal / 100)}.
            </p>
          )}
      </div>
    </div>
  );
};

// One line of the receipt
const Line = ({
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

// Paste a receipt's text or scan a photo of it, check what was read, then add it
// to the bill. Text and photo live only here, and go when this is unmounted.
const PasteReceipt = ({
  open,
  photo,
  bill,
  rows,
  onPickPhoto,
  onAdd,
  onClose,
  onExited,
}) => {
  const [text, setText] = useState("");
  const [draft, setDraft] = useState(null);
  const [readText, setReadText] = useState(null); // what the draft came from
  const [reviewing, setReviewing] = useState(false);
  const [nothingFound, setNothingFound] = useState(false);
  const [keep, setKeep] = useState({});
  const [removed, setRemoved] = useState(null); // the last one, for Undo
  const [atTotal, setAtTotal] = useState(null); // the line total in use
  const [photoShown, setPhotoShown] = useState(false); // full width
  const headingRef = useRef();
  const textRef = useRef();
  const listRef = useRef();
  const undoRef = useRef();
  const nextKey = useRef(0);

  const phone = useMediaQuery("(max-width: 599px), (max-height: 499px)", {
    noSsr: true,
  });
  const touch = useMediaQuery("(pointer: coarse)", { noSsr: true });
  const still = useMediaQuery("(prefers-reduced-motion: reduce)", {
    noSsr: true,
  });
  const fit = useFitViewport();
  const canPaste = Boolean(navigator.clipboard?.readText);

  const readDraftFrom = (source) => {
    try {
      return createDraft(parseReceipt(source));
    } catch {
      return createDraft(null);
    }
  };

  const startReview = (next) => {
    nextKey.current = next.items.length;
    setDraft(next);
    setKeep({});
    setRemoved(null);
    setAtTotal(null);
    setPhotoShown(false);
    setReviewing(true);
  };

  const reader = usePhotoRead(photo, (found) => {
    const next = readDraftFrom(found);
    if (next.items.length === 0) return "no-items";
    setReadText(null); // the draft no longer comes from the pasted text
    startReview(next);
    return null;
  });
  const { status } = reader;
  const screen = reviewing ? "review" : status?.state || "paste";

  // Where focus goes on a new step. A phone's keyboard is left down at first,
  // so the whole sheet can be seen.
  const focusStep = () => {
    if (screen === "paste" && !touch) textRef.current?.focus();
    else headingRef.current?.focus();
  };
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current) focusStep();
    shown.current = true;
  }, [screen]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => {
    reader.stop();
    onClose();
  };

  const changeText = (value) => {
    setText(value);
    setNothingFound(false);
  };

  const paste = async () => {
    try {
      const pasted = await navigator.clipboard.readText();
      if (pasted) changeText(pasted);
    } catch {
      // refused: the box can still be pasted into by hand
    }
  };

  const read = () => {
    // Coming back to the same text keeps what was corrected
    if (text === readText) {
      setReviewing(true);
      return;
    }
    const next = readDraftFrom(text);
    if (next.items.length === 0) {
      setDraft(null);
      setReadText(null);
      setNothingFound(true);
      return;
    }
    setReadText(text);
    startReview(next);
  };

  const changeLine = (key, change) =>
    setDraft((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.key === key ? { ...item, ...change } : item
      ),
    }));

  // One tap removes; the last one removed can be brought back
  const removeLine = (index) => {
    flushSync(() => {
      setRemoved({ item: draft.items[index], index });
      setDraft((prev) => ({
        ...prev,
        items: prev.items.filter((item, i) => i !== index),
      }));
    });
    undoRef.current.focus();
  };

  const lineBoxes = (selector) => listRef.current.querySelectorAll(selector);

  const undoRemove = () => {
    const index = Math.min(removed.index, draft.items.length);
    flushSync(() => {
      setDraft((prev) => {
        const items = [...prev.items];
        items.splice(index, 0, removed.item);
        return { ...prev, items };
      });
      setRemoved(null);
    });
    lineBoxes(".line-remove")[index].focus();
  };

  // Rendered at once, so a phone opens its keyboard within the tap
  const addLine = () => {
    const key = nextKey.current++;
    flushSync(() =>
      setDraft((prev) => ({
        ...prev,
        items: [...prev.items, draftLine(key)],
      }))
    );
    const names = lineBoxes(".line-name textarea");
    names[names.length - 1].focus();
  };

  // Focus moves within the key press or tap, so the keyboard stays up
  const focusName = (index) => lineBoxes(".line-name textarea")[index]?.focus();

  // Return: quantity, name, line total, then the next line's name
  const handleReturn = (index) => (e) => {
    if (!isReturn(e)) return;
    e.preventDefault();
    if (e.repeat) return;
    const line = e.target.closest("li");
    if (e.target.classList.contains("line-qty")) {
      line.querySelector(".line-name textarea").focus();
    } else if (!e.target.classList.contains("line-total")) {
      line.querySelector(".line-total").focus();
    } else if (index < draft.items.length - 1) {
      focusName(index + 1);
    } else {
      e.target.blur();
    }
  };

  const setExtra = (name, value) =>
    setDraft((prev) => ({ ...prev, [name]: value }));

  const addExtra = (name) => {
    flushSync(() => setExtra(name, ""));
    document.getElementById(`receipt-${name}`).focus();
  };

  // Asked at each try while a price is missing
  const add = () => {
    const missing = values.noPrice.length;
    const question =
      missing === 1
        ? "1 item has no price. Add anyway?"
        : `${missing} items have no price. Add anyway?`;
    if (missing && !window.confirm(question)) {
      listRef.current
        .querySelector(".line-total[aria-invalid='true']")
        .scrollIntoView?.({ block: "center" });
      return;
    }
    onAdd(values, keep);
  };

  const values = reviewing ? readDraft(draft) : null;
  const plan = values && planReceipt(values, rows, bill, keep);
  const has = billHas(bill);
  const count = values?.lines.length;
  // An iPhone's number pad has no Return, so a button stands in for it
  const atIndex = draft ? draft.items.findIndex((i) => i.key === atTotal) : -1;
  const showNext = touch && atIndex >= 0 && atIndex < draft.items.length - 1;
  const undo = removed && (
    <li className="receipt-undo" key="undo">
      <span>Removed {removed.item.name || "a line"}</span>
      <Button
        ref={undoRef}
        className="extra-button"
        aria-label={`Undo removing ${removed.item.name || "the line"}`}
        onClick={undoRemove}
      >
        Undo
      </Button>
    </li>
  );
  const lines = reviewing
    ? draft.items.map((item, index) => (
        <Line
          key={item.key}
          item={item}
          number={index + 1}
          errors={values.errors}
          noPrice={values.noPrice.includes(item.key)}
          noName={values.noName.includes(item.key)}
          last={index === draft.items.length - 1}
          onChange={(change) => changeLine(item.key, change)}
          onRemove={() => removeLine(index)}
          onReturn={handleReturn(index)}
          onTotalFocus={(on) => setAtTotal(on ? item.key : null)}
        />
      ))
    : [];
  // Undo sits where the line was
  if (removed) lines.splice(removed.index, 0, undo);
  const differs =
    plan && Math.round(plan.after.total * 100) !== values.sumCents;

  return (
    <Dialog
      ref={fit}
      className="receipt-dialog"
      open={open}
      fullScreen={phone}
      fullWidth
      maxWidth="sm"
      // A stray click beside the sheet doesn't throw away what's in it
      onClose={(e, reason) => {
        if (reason !== "backdropClick" || (!text && !photo)) close();
      }}
      disableRestoreFocus
      transitionDuration={still ? 0 : undefined}
      TransitionProps={{ onEntered: focusStep, onExited }}
      PaperProps={{ className: "receipt-sheet" }}
      aria-labelledby="receipt-title"
    >
      <header className="receipt-header">
        <h2
          id="receipt-title"
          ref={headingRef}
          tabIndex={-1}
          aria-describedby={reviewing ? "receipt-lead" : undefined}
        >
          {reviewing
            ? "Check the receipt"
            : status
              ? "Scan receipt"
              : "Paste receipt"}
        </h2>
        <Button className="text-action" onClick={close}>
          Cancel
        </Button>
      </header>

      {screen !== "paste" && screen !== "review" ? (
        <PhotoScreen status={status} url={reader.url} />
      ) : screen === "paste" ? (
        <div className="receipt-body is-paste" key="paste">
          <p id="receipt-how">
            In Photos, press and hold the receipt's text, select it and copy.
            Then paste it here.
          </p>
          {nothingFound && (
            <p className="receipt-alert" role="alert">
              <WarningIcon aria-hidden="true" fontSize="small" />
              No items found in this text. Fix it below, or copy the receipt
              again.
            </p>
          )}
          <textarea
            ref={textRef}
            className="text-box receipt-text"
            aria-label="Receipt text"
            aria-describedby="receipt-how"
            value={text}
            onChange={(e) => changeText(e.target.value)}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
          <div className="paste-line">
            {canPaste && (
              <Button className="paste-button" onClick={paste}>
                Paste
              </Button>
            )}
            <p className="note">Stays on your device. Not saved or sent.</p>
          </div>
        </div>
      ) : (
        <div className="receipt-body" key="review">
          {status && reader.url && (
            <div className="receipt-photo">
              <button
                type="button"
                className="photo-toggle"
                aria-expanded={photoShown}
                onClick={() => setPhotoShown((shown) => !shown)}
              >
                {!photoShown && <img src={reader.url} alt="" />}
                {photoShown ? "Hide photo" : "View photo"}
              </button>
              {photoShown && <img src={reader.url} alt="Your receipt" />}
            </div>
          )}
          <p id="receipt-lead" className="receipt-lead">
            {leadLine(draft.problems)}
          </p>
          <div className="line-headings" aria-hidden="true">
            <span>Qty</span>
            <span>Item</span>
            <span>Line total</span>
          </div>
          <ol className="receipt-lines" ref={listRef}>
            {lines}
          </ol>
          <Button className="add-item" fullWidth onClick={addLine}>
            + Add a line
          </Button>

          <div className="receipt-extras">
            {EXTRAS.map(([name, label, added]) =>
              draft[name] === null ? (
                <div className="extra" key={name}>
                  <Button
                    className="extra-button add-extra"
                    onClick={() => addExtra(name)}
                  >
                    + Add {added}
                  </Button>
                </div>
              ) : (
                <div className="extra" key={name}>
                  <div className="extra-line">
                    <label htmlFor={`receipt-${name}`}>{label}</label>
                    <span aria-hidden="true">
                      {name === "discount" ? "−$" : "$"}
                    </span>
                    <input
                      id={`receipt-${name}`}
                      className="text-box"
                      value={draft[name]}
                      inputMode="decimal"
                      placeholder="0.00"
                      autoComplete="off"
                      enterKeyHint="done"
                      {...selectOnTap}
                      onKeyDown={(e) => {
                        if (isReturn(e)) e.target.blur();
                      }}
                      aria-invalid={Boolean(values.errors[name])}
                      onChange={(e) => setExtra(name, e.target.value)}
                    />
                    <Button
                      className="extra-button"
                      aria-label={`Remove ${label.toLowerCase()}`}
                      onClick={() => setExtra(name, null)}
                    >
                      Remove
                    </Button>
                  </div>
                  {values.errors[name] && (
                    <p className="field-error">Enter an amount, 0 or more.</p>
                  )}
                  {name === "fees" && draft.feeNames.length > 0 && (
                    <p className="note fee-names">
                      {draft.feeNames.join(", ")}
                    </p>
                  )}
                  {has[name] && values[name] !== null && (
                    <div className="replace">
                      <p className="note">
                        {keep[name]
                          ? `Your bill's ${name} (${describe(name, bill)}) ${
                              name === "fees"
                                ? "stay. These aren't"
                                : "stays. This one isn't"
                            } added.`
                          : `Replaces your bill's ${name} (${describe(
                              name,
                              bill
                            )}).`}
                      </p>
                      <label>
                        <input
                          type="checkbox"
                          checked={Boolean(keep[name])}
                          onChange={(e) => {
                            const { checked } = e.target;
                            setKeep((prev) => ({ ...prev, [name]: checked }));
                          }}
                        />
                        Keep my bill's {name}
                      </label>
                    </div>
                  )}
                </div>
              )
            )}
          </div>

          {plan.discountLine && (
            <p className="note">
              The discount goes in as its own line, so the amount is exact.
            </p>
          )}
          {(differs || rows.some((row) => Number(row.price))) && (
            <p className="after-total">
              Your whole bill after adding:{" "}
              <strong>{formatMoney(plan.after.total)}</strong>
              <span className="note">Counting what's already on the bill.</span>
            </p>
          )}
        </div>
      )}

      {(screen === "failed" || screen === "done") && (
        <footer className="receipt-footer">
          <div className="receipt-actions is-stacked">
            <Button
              className="primary-button"
              variant="contained"
              color="primary"
              onClick={onPickPhoto}
            >
              Try another photo
            </Button>
            <Button className="back-button" onClick={reader.forget}>
              Paste text instead
            </Button>
            {screen === "done" && (
              <Button
                className="back-button"
                onClick={() => setReviewing(true)}
              >
                Back to your items
              </Button>
            )}
          </div>
        </footer>
      )}

      {(screen === "paste" || screen === "review") && (
        <footer className="receipt-footer">
          {reviewing ? (
            <>
              <SumCheck draft={draft} values={values} />
              {!values.isValid && (
                <p className="field-error">Fix the marked boxes to add.</p>
              )}
              <div className="receipt-actions">
                {showNext ? (
                  <Button
                    className="back-button"
                    // Keeps the keyboard up for the next name
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => focusName(atIndex + 1)}
                  >
                    Next
                  </Button>
                ) : (
                  <Button
                    className="back-button"
                    onClick={() => setReviewing(false)}
                  >
                    Back
                  </Button>
                )}
                <Button
                  className="primary-button"
                  variant="contained"
                  color="primary"
                  disabled={!values.isValid || count === 0}
                  onClick={add}
                >
                  {count === 0
                    ? "Add items to bill"
                    : `Add ${count} ${count === 1 ? "item" : "items"} to bill`}
                </Button>
              </div>
            </>
          ) : (
            <div className="receipt-actions">
              <Button
                className="primary-button"
                variant="contained"
                color="primary"
                disabled={!text.trim()}
                onClick={read}
              >
                Read receipt
              </Button>
            </div>
          )}
        </footer>
      )}
    </Dialog>
  );
};

export default PasteReceipt;
