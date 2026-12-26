import React from "react";

const units = [
  ["percentage", "%", "as a percentage"],
  ["absolute", "$", "in dollars"],
];

// The % and $ buttons inside an amount box
const UnitButtons = ({ type, label, onChange }) => (
  <div className="units">
    {units.map(([value, text, name]) => (
      <button
        key={value}
        type="button"
        aria-label={`${label} ${name}`}
        aria-pressed={type === value}
        onClick={() => onChange(value)}
      >
        {text}
      </button>
    ))}
  </div>
);

export default UnitButtons;
