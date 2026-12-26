import React, { useRef, useState } from "react";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import ClearIcon from "@mui/icons-material/Clear";

// Who is on the bill: a chip each, and a field to add more
const PeopleSection = ({ people, onAdd, onRemove }) => {
  const [draft, setDraft] = useState("");
  const inputRef = useRef();

  // A form, so Enter and the phone keyboard's return key add too
  const handleSubmit = (e) => {
    e.preventDefault();
    onAdd(draft);
    setDraft("");
    inputRef.current.focus(); // ready for the next name
  };

  return (
    <section className="people-section card" aria-labelledby="people-label">
      <h2 id="people-label" className="card-title">
        People
      </h2>
      {people.length > 0 && (
        <ul className="people-chips">
          {people.map((person) => (
            <li key={person.id}>
              <span className="person-name">{person.name}</span>
              <IconButton
                color="inherit"
                sx={{ width: 44, height: 44, flexShrink: 0 }}
                aria-label={`Remove ${person.name}`}
                onClick={() => onRemove(person)}
              >
                <ClearIcon fontSize="small" />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      <form className="people-form" onSubmit={handleSubmit}>
        <input
          id="person-name"
          className="text-box"
          value={draft}
          placeholder="Add a name"
          aria-label="Add a name"
          onChange={(e) => setDraft(e.target.value)}
          ref={inputRef}
          autoCapitalize="words"
          autoComplete="off"
          enterKeyHint="done"
        />
        <Button
          type="submit"
          className="primary-button"
          variant="contained"
          color="primary"
          // Keeps the field focused, so the phone keyboard stays open
          onMouseDown={(e) => e.preventDefault()}
        >
          Add
        </Button>
      </form>
    </section>
  );
};

export default PeopleSection;
