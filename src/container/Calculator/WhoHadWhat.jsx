import React from "react";
import { formatMoney } from "../../utils/money";
import { toggleSharer } from "../../utils/splitView";

// A hidden bold copy of the text keeps the width the same when pressed
const Pill = ({ pressed, text, ...props }) => (
  <button type="button" className="pill" aria-pressed={pressed} {...props}>
    <span data-text={text}>{text}</span>
  </button>
);

const WhoHadWhat = ({ items, people, onChange }) => (
  <section aria-label="Who had what?">
    {items.length === 0 && (
      <p className="note no-split-items">
        Add items above to choose who had them.
      </p>
    )}
    <ul className="split-list">
      {items.map((item) => (
        <li key={item.id} className="had-item">
          <div className="money-line had-title">
            <span>{item.name}</span>
            <span>{formatMoney(item.cents / 100)}</span>
          </div>
          <div className="had-buttons">
            <Pill
              pressed={item.sharedBy.length === 0}
              text="All"
              aria-label={`${item.name}: Everyone`}
              onClick={() => onChange(item.id, [])}
            />
            {people.map((person) => (
              <Pill
                key={person.id}
                pressed={item.sharedBy.includes(person.id)}
                text={person.name}
                aria-label={`${item.name}: ${person.name}`}
                onClick={() =>
                  onChange(
                    item.id,
                    toggleSharer(item.sharedBy, people, person.id)
                  )
                }
              />
            ))}
          </div>
        </li>
      ))}
    </ul>
  </section>
);

export default WhoHadWhat;
