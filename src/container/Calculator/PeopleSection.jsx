import React, { useRef, useState } from "react";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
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
    <section className="people-section" aria-labelledby="people-label">
      <Typography id="people-label" component="h2" color="text.secondary">
        People
      </Typography>
      {people.length > 0 && (
        <ul className="people-chips">
          {people.map((person) => (
            <li key={person.id}>
              <Chip
                sx={{
                  height: 44,
                  maxWidth: "100%",
                  borderRadius: "22px",
                  fontSize: "1rem",
                  "& .MuiChip-label": {
                    display: "flex",
                    alignItems: "center",
                    minWidth: 0,
                    pr: 0,
                  },
                }}
                label={
                  <>
                    <span className="person-name">{person.name}</span>
                    <IconButton
                      sx={{ width: 44, height: 44, flexShrink: 0 }}
                      aria-label={`Remove ${person.name}`}
                      onClick={() => onRemove(person)}
                    >
                      <ClearIcon fontSize="small" />
                    </IconButton>
                  </>
                }
              />
            </li>
          ))}
        </ul>
      )}
      <form className="people-form" onSubmit={handleSubmit}>
        <TextField
          id="person-name"
          value={draft}
          label="Add a name"
          onChange={(e) => setDraft(e.target.value)}
          inputRef={inputRef}
          inputProps={{
            autoCapitalize: "words",
            autoComplete: "off",
            enterKeyHint: "done",
          }}
          sx={{
            flex: 1,
            minWidth: 0,
            // 16px or more, so iOS doesn't zoom in
            "& .MuiInputLabel-root, & .MuiInputBase-input": {
              fontSize: "1rem",
            },
          }}
        />
        <Button
          type="submit"
          variant="contained"
          color="primary"
          sx={{ minWidth: 64, minHeight: 44, flexShrink: 0 }}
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
