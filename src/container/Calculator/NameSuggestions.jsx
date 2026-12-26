import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { suggestNames } from "../../utils/nameSuggestions";
import { readPastNames } from "../../utils/pastNames";
import { keepCellOpen } from "../../utils/keepCellOpen";

const MIN_TYPED = 2;
// How long after a pick a press on the button counts as a double tap
const DOUBLE_TAP = 400;

// The box under the items: its button, or name pills in the same place while
// the last row's name is typed. Holds what's typed, so the grid and the rest of
// the page don't render on each key.
const NameSuggestions = ({ gridBoxRef, openCell, onPick, children }) => {
  const [typed, setTyped] = useState(null); // the input and its suggestions
  const pills = useRef(null);
  const pressed = useRef(null); // where and when the finger or mouse went down
  const pickedAt = useRef(-Infinity);

  useEffect(() => {
    const box = gridBoxRef.current;
    let session = {}; // past names are read once for each opened box
    const onInput = ({ target }) => {
      if (!target.closest('.ag-cell-inline-editing[col-id="name"]')) return;
      if (session.input !== target) {
        session = { input: target, past: readPastNames() };
      }
      const text = target.value;
      const enough = Array.from(text.trim()).length >= MIN_TYPED;
      const names = enough ? suggestNames(text, session.past) : [];
      setTyped({ input: target, names });
    };
    box.addEventListener("input", onInput);
    return () => box.removeEventListener("input", onInput);
  }, [gridBoxRef]);

  useEffect(() => {
    const press = ({ target, timeStamp }) =>
      (pressed.current = { target, time: timeStamp });
    const cancel = () => (pressed.current = null);
    document.addEventListener("pointerdown", press, true);
    document.addEventListener("pointercancel", cancel, true);
    return () => {
      document.removeEventListener("pointerdown", press, true);
      document.removeEventListener("pointercancel", cancel, true);
    };
  }, []);

  // A phone sends the click to whatever is under the finger on release, so one
  // that was swapped in since the press must not take it. Nor must the button
  // take the second tap of a double tap on a pill.
  const handleClickCapture = (e) => {
    const start = pressed.current;
    pressed.current = null;
    const button = e.target.closest("button");
    // detail is 0 for keys, which press nothing
    if (!button || !start || e.detail === 0) return;
    const doubleTap =
      button.classList.contains("add-item") &&
      start.time - pickedAt.current < DOUBLE_TAP;
    if (button.contains(start.target) && !doubleTap) return;
    e.preventDefault();
    e.stopPropagation();
  };

  const shown = openCell?.isLastName && typed?.input.isConnected;
  const names = shown ? typed.names : [];

  // Pills that don't fit whole wrap out of sight: hide those from everyone
  useLayoutEffect(() => {
    const all = Array.from(pills.current?.children ?? []);
    all.forEach((pill) => {
      const wrapped = pill.offsetTop > all[0].offsetTop;
      pill.style.visibility = wrapped ? "hidden" : "";
    });
  });

  return (
    <div
      className={`add-slot${names.length ? " has-names" : ""}`}
      onMouseDown={keepCellOpen}
      onClickCapture={handleClickCapture}
    >
      {children}
      {names.length > 0 && (
        <div
          ref={pills}
          className="name-pills"
          role="group"
          aria-label="Suggested names"
        >
          {names.map((name) => (
            // Not a Tab stop: leaving the box would close it
            <button
              key={name}
              type="button"
              tabIndex={-1}
              className="name-pill"
              onClick={(e) => {
                pickedAt.current = e.timeStamp;
                onPick(name);
              }}
            >
              <span>{name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default NameSuggestions;
