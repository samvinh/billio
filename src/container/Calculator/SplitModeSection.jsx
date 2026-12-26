import React from "react";

const modes = [
  ["even", "Evenly"],
  ["item", "By item"],
];

const SplitModeSection = ({ splitMode, onChange }) => (
  <div className="segmented">
    {modes.map(([mode, label]) => (
      <button
        key={mode}
        type="button"
        aria-pressed={splitMode === mode}
        onClick={() => onChange(mode)}
      >
        {label}
      </button>
    ))}
  </div>
);

export default SplitModeSection;
