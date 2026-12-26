import React from "react";
import Typography from "@mui/material/Typography";
import ChoiceButton from "./ChoiceButton";

const modes = [
  ["even", "Evenly"],
  ["item", "By item"],
];

const SplitModeSection = ({ splitMode, onChange }) => (
  <section className="split-section" aria-labelledby="split-mode-label">
    <Typography id="split-mode-label" component="h2" color="text.secondary">
      Split the bill
    </Typography>
    <div className="split-modes">
      {modes.map(([mode, label]) => (
        <ChoiceButton
          key={mode}
          pressed={splitMode === mode}
          onClick={() => onChange(mode)}
        >
          {label}
        </ChoiceButton>
      ))}
    </div>
  </section>
);

export default SplitModeSection;
