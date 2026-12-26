import React from "react";
import Typography from "@mui/material/Typography";
import { formatMoney } from "../../utils/money";
import { toggleSharer } from "../../utils/splitView";
import ChoiceButton from "./ChoiceButton";

// Don't take focus from an open cell: that would save it, and could move the
// buttons before the tap lands. onChange saves it instead.
const keepCellOpen = (e) => {
  if (document.activeElement?.closest(".ag-cell")) e.preventDefault();
};

const WhoHadWhat = ({ items, people, onChange }) => (
  <section className="split-section" aria-labelledby="had-what-label">
    <Typography id="had-what-label" component="h2" color="text.secondary">
      Who had what?
    </Typography>
    {items.length === 0 && (
      <Typography variant="body2" color="text.secondary">
        Add items above to choose who had them.
      </Typography>
    )}
    <ul className="split-list">
      {items.map((item) => (
        <li key={item.id} className="had-item">
          <div className="money-line">
            <Typography component="span">{item.name}</Typography>
            <Typography component="span">
              {formatMoney(item.cents / 100)}
            </Typography>
          </div>
          <div className="had-buttons">
            <ChoiceButton
              pressed={item.sharedBy.length === 0}
              aria-label={`${item.name}: Everyone`}
              onMouseDown={keepCellOpen}
              onClick={() => onChange(item.id, [])}
            >
              Everyone
            </ChoiceButton>
            {people.map((person) => (
              <ChoiceButton
                key={person.id}
                pressed={item.sharedBy.includes(person.id)}
                aria-label={`${item.name}: ${person.name}`}
                onMouseDown={keepCellOpen}
                onClick={() =>
                  onChange(
                    item.id,
                    toggleSharer(item.sharedBy, people, person.id)
                  )
                }
              >
                {person.name}
              </ChoiceButton>
            ))}
          </div>
        </li>
      ))}
    </ul>
  </section>
);

export default WhoHadWhat;
