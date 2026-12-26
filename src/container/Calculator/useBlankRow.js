import { useCallback, useEffect, useRef } from "react";
import { isUntouched } from "../../utils/blankRow";

// How long to wait for the click after a press is let go
const CLICK_WAIT = 700;

// Quietly removes a row added by Next item if it's left untouched. A tap is
// let finish first, so nothing moves from under the finger.
export const useBlankRow = (gridRef, removeRow) => {
  const watched = useRef(null); // the row's ID
  const remove = useRef(removeRow);
  remove.current = removeRow;

  const watch = useCallback((id) => {
    watched.current = id;
  }, []);

  // force: remove even though a cell of the row still has focus
  const settle = useCallback(
    (force) => {
      const api = gridRef.current?.api;
      const id = watched.current;
      if (!id || !api || api.isDestroyed()) return;
      const node = api.getRowNode(id);
      // Once it has something in it, it stays for good
      if (!node || !isUntouched(node.data)) {
        watched.current = null;
        return;
      }
      const editing = api
        .getEditingCells()
        .some((cell) => api.getDisplayedRowAtIndex(cell.rowIndex) === node);
      const focused = document.activeElement?.closest(".ag-row");
      if (editing || (!force && focused?.getAttribute("row-id") === id)) return;
      watched.current = null;
      remove.current(id);
    },
    [gridRef]
  );

  useEffect(() => {
    let pressing = false;
    let timer;
    const later = (wait) => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        pressing = false;
        settle();
      }, wait);
    };
    const press = () => {
      pressing = true;
      clearTimeout(timer);
    };
    const release = () => later(CLICK_WAIT);
    const click = () => later(0);
    // Focus leaving without a tap: the keyboard closing, or Tab
    const focusOut = () => {
      if (!pressing) later(0);
    };

    const listeners = [
      ["pointerdown", press, true],
      ["mousedown", press, true],
      ["pointerup", release, true],
      ["mouseup", release, true],
      ["pointercancel", release, true],
      ["click", click, false], // after the tapped thing has had it
      ["focusout", focusOut, false],
    ];
    listeners.forEach((args) => document.addEventListener(...args));
    return () => {
      clearTimeout(timer);
      listeners.forEach((args) => document.removeEventListener(...args));
    };
  }, [settle]);

  return { watch, settle };
};
