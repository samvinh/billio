import React from "react";
import LinearProgress from "@mui/material/LinearProgress";
import WarningIcon from "@mui/icons-material/Warning";

const TIP = "Lay the receipt flat, in good light, filling the frame.";

const FAILURES = {
  "load-failed": "The reader couldn't load. Check your connection.",
  "bad-image": "That image couldn't be opened.",
  "no-text": `No text found in this photo. ${TIP}`,
  "no-items": `No items found in this photo. ${TIP}`,
};

const STEPS = {
  loading: "Getting the reader ready",
  reading: "Reading your receipt",
};

// The sheet's body while a photo is read, after it failed, or on coming back
const PhotoScreen = ({ status, url }) => {
  const reading = status.state === "reading";
  const step = status.step === "reading" ? "reading" : "loading";
  const percent = Math.round(
    Math.min(Math.max(Number(status.progress) || 0, 0), 1) * 100
  );

  return (
    <div className="receipt-body is-photo">
      {status.state === "failed" && (
        <p className="receipt-alert" role="alert">
          <WarningIcon aria-hidden="true" fontSize="small" />
          {FAILURES[status.error] || "The photo couldn't be read."}
        </p>
      )}
      {url && (
        <img className="photo-preview" src={url} alt="Your receipt" key={url} />
      )}
      {/* Announced once a step, not at each tick of the bar */}
      <div role="status">{reading && <p>{STEPS[step]}</p>}</div>
      {reading && (
        <>
          <LinearProgress
            className="photo-progress"
            variant="determinate"
            value={percent}
            aria-label={STEPS[step]}
          />
          {step === "loading" && (
            <p className="note">Only slow the first time</p>
          )}
        </>
      )}
      {status.state !== "failed" && (
        <p className="note">Your photo stays on your device.</p>
      )}
    </div>
  );
};

export default PhotoScreen;
