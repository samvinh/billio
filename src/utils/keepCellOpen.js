// Don't take focus from an open cell: that would save it, and a row that grew
// could move the button before the tap lands. The tap handler saves it instead.
export const keepCellOpen = (e) => {
  if (document.activeElement?.closest(".ag-cell")) e.preventDefault();
};
