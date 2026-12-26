// Space left between the row or button and the edge of the screen
const GAP = 8;

// How far to scroll down (negative is up) to show the open row and the button.
// The row wins when there isn't room for both.
export const scrollNeeded = ({ row, button, top, bottom }) => {
  const low = top + GAP;
  const high = bottom - GAP;
  if (row.top < low) return row.top - low;
  const end = button.bottom - row.top <= high - low ? button.bottom : row.bottom;
  return end > high ? Math.min(end - high, row.top - low) : 0;
};

// Scrolls now, and again whenever the visible area changes, as it does when a
// phone's keyboard comes up. Returns the cleanup.
export const keepInView = (getElements) => {
  const viewport = window.visualViewport;
  if (!viewport) return undefined;

  const scroll = () => {
    const { row, button, bar } = getElements();
    if (!row || !button) return;
    const top = viewport.offsetTop;
    let bottom = top + viewport.height;
    // The bottom bar covers the page wherever it shows
    const cover = bar?.getBoundingClientRect();
    if (cover && cover.top < bottom && cover.bottom > top) bottom = cover.top;

    const distance = scrollNeeded({
      row: row.getBoundingClientRect(),
      button: button.getBoundingClientRect(),
      top,
      bottom,
    });
    if (Math.abs(distance) < 1) return;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    window.scrollBy({
      top: distance,
      behavior: still?.matches ? "auto" : "smooth",
    });
  };

  let frame;
  // After the layout has settled
  const schedule = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(scroll);
  };
  schedule();
  viewport.addEventListener("resize", schedule);
  return () => {
    cancelAnimationFrame(frame);
    viewport.removeEventListener("resize", schedule);
  };
};
