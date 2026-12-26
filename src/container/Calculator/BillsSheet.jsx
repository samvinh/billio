import React, { useRef, useState } from "react";
import { format } from "date-fns";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import useMediaQuery from "@mui/material/useMediaQuery";
import { summary } from "../../utils/savedBills";
import { formatMoney } from "../../utils/money";
import "./PasteReceipt.css"; // the same sheet as a receipt's
import "./BillsSheet.css";

// An iPhone or iPad, in the browser rather than opened from the Home Screen
const couldAddToHomeScreen = () => {
  const { userAgent, platform, maxTouchPoints, standalone } = navigator;
  const apple =
    /iP(hone|ad|od)/.test(userAgent) ||
    (platform === "MacIntel" && maxTouchPoints > 1); // an iPad
  return (
    apple &&
    !standalone &&
    !window.matchMedia?.("(display-mode: standalone)")?.matches
  );
};

// The saved bills, newest first. bills is the list as read when this opened,
// and after each change made here.
const BillsSheet = ({
  open,
  bills,
  currentId,
  saveFailed,
  onNew,
  onOpen,
  onCopy,
  onDelete,
  onClose,
}) => {
  const [said, setSaid] = useState(""); // for screen readers
  const newRef = useRef();
  const phone = useMediaQuery("(max-width: 599px), (max-height: 499px)", {
    noSsr: true,
  });
  const still = useMediaQuery("(prefers-reduced-motion: reduce)", {
    noSsr: true,
  });

  const copy = ({ id, title }) => {
    setSaid(onCopy(id) ? `Copied ${title}` : "");
  };
  const remove = ({ id, title }) => {
    if (!window.confirm(`Delete "${title}"? This can't be undone.`)) return;
    setSaid(onDelete(id) ? `Deleted ${title}` : "");
    newRef.current.focus(); // its own buttons are gone
  };

  return (
    <Dialog
      open={open}
      fullScreen={phone}
      fullWidth
      maxWidth="sm"
      onClose={onClose}
      transitionDuration={still ? 0 : undefined}
      PaperProps={{ className: "receipt-sheet" }}
      aria-labelledby="bills-title"
    >
      <header className="receipt-header">
        <h2 id="bills-title">Bills</h2>
        <Button className="text-action" onClick={onClose}>
          Close
        </Button>
      </header>
      <div className="receipt-body">
        {/* The page's own line is behind the sheet */}
        {saveFailed && (
          <p className="save-warning" role="alert">
            This bill can't be saved on this device.
          </p>
        )}
        <Button
          ref={newRef}
          className="add-item bills-new"
          fullWidth
          onClick={onNew}
        >
          + New bill
        </Button>
        {bills.length === 0 && (
          <p className="bills-empty">
            No saved bills yet. Start one and it's kept here for you.
          </p>
        )}
        <ul className="bills-list">
          {bills.map(summary).map((bill) => (
            <li key={bill.id}>
              <button
                type="button"
                className="bill-open"
                aria-current={bill.id === currentId || undefined}
                onClick={() => onOpen(bill.id)}
              >
                <span className="bill-title">{bill.title}</span>
                <span className="bill-total">{formatMoney(bill.total)}</span>
                <span className="bill-date">
                  {format(bill.date, "MMM d, yyyy · h:mm a")}
                </span>
                {bill.id === currentId && (
                  <span className="bill-now">Open now</span>
                )}
              </button>
              <div className="bill-actions">
                <Button
                  className="text-action"
                  aria-label={`Copy ${bill.title}`}
                  onClick={() => copy(bill)}
                >
                  Copy
                </Button>
                <Button
                  className="text-action is-delete-bill"
                  aria-label={`Delete ${bill.title}`}
                  onClick={() => remove(bill)}
                >
                  Delete
                </Button>
              </div>
            </li>
          ))}
        </ul>
        <p className="note bills-hint">
          Bills are saved only on this device.
          {couldAddToHomeScreen() &&
            " To keep them safe on an iPhone, add Billio to your Home Screen."}
        </p>
        <p className="visually-hidden" role="status">
          {said}
        </p>
      </div>
    </Dialog>
  );
};

export default BillsSheet;
