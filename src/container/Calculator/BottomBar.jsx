import React, { useEffect, useRef, useState } from "react";
import Button from "@mui/material/Button";
import { formatMoney } from "../../utils/money";
import { keepCellOpen } from "../../utils/keepCellOpen";

// The total and the PDF button, always in reach
const BottomBar = ({ total, estimated, ready, onExport, share }) => {
  const label = estimated ? "Estimated total" : "Total";
  const amount = formatMoney(total);
  const message = `${label} ${amount}`;

  // Announce the total once it settles, not on every key, and not on opening
  const [announcement, setAnnouncement] = useState("");
  const last = useRef(null);
  useEffect(() => {
    if (!ready) return;
    if (last.current === null) last.current = message;
    if (last.current === message) return;
    const timer = setTimeout(() => {
      last.current = message;
      setAnnouncement(message);
    }, 1000);
    return () => clearTimeout(timer);
  }, [ready, message]);

  return (
    <footer className="bottom-bar">
      <div className="column bottom-bar-content">
        <div className="bottom-total">
          <span>{label}</span>
          <strong>{amount}</strong>
        </div>
        <Button
          className="primary-button"
          variant="contained"
          color="primary"
          onMouseDown={keepCellOpen}
          onClick={onExport}
        >
          {share ? "Share PDF" : "Export PDF"}
        </Button>
        <p className="visually-hidden" aria-live="polite">
          {announcement}
        </p>
      </div>
    </footer>
  );
};

export default BottomBar;
