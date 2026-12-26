import React from "react";

// How many ways to split, when fewer than two people are named
const PeopleCount = ({ count, onChange }) => (
  <div className="option people-count" role="group" aria-label="People">
    <h3>People</h3>
    <button
      type="button"
      aria-label="Fewer people"
      disabled={count <= 1}
      onClick={() => onChange(Math.max(1, Math.ceil(count) - 1))}
    >
      −
    </button>
    <output>{count}</output>
    <button
      type="button"
      aria-label="More people"
      onClick={() => onChange(Math.max(1, Math.floor(count) + 1))}
    >
      +
    </button>
  </div>
);

export default PeopleCount;
