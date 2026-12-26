import React, { useEffect, useRef, useState } from "react";
import Button from "@mui/material/Button";
import useMediaQuery from "@mui/material/useMediaQuery";

// Sends the split to a group chat. A "" message hides the button. getText is
// asked at the tap, so it includes what was just typed.
const TextSplit = ({ message, getText }) => {
  const [copied, setCopied] = useState(false);
  const [byHand, setByHand] = useState(""); // shown if nothing else worked
  const timer = useRef();
  const touch = useMediaQuery("(pointer: coarse)", { noSsr: true });
  useEffect(() => () => clearTimeout(timer.current), []);

  const copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setByHand(text);
      return;
    }
    setByHand("");
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2000);
  };

  const send = async () => {
    const text = getText();
    if (!text) return;
    if (touch && navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch (error) {
        if (error?.name === "AbortError") return; // closed the menu
      }
    }
    await copy(text);
  };

  if (!message) return null;

  return (
    <div className="text-split">
      <Button className="text-split-button" fullWidth onClick={send}>
        {copied ? "Copied" : "Text the split"}
      </Button>
      <p className="visually-hidden" role="status">
        {copied ? "Copied" : ""}
      </p>
      {byHand && (
        <>
          <p className="note">Press and hold to copy this.</p>
          <textarea
            className="text-box text-split-text"
            aria-label="The split as text"
            readOnly
            rows={byHand.split("\n").length + 1}
            value={byHand}
            onFocus={(e) => e.target.select()}
          />
        </>
      )}
    </div>
  );
};

export default TextSplit;
