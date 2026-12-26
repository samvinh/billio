import { createRowId, emptyBill, getRowData } from "../utils/calculatorUtils";
import { removeFromRows } from "../utils/people";
import { PAST_NAMES_KEY } from "../utils/pastNames";
import { clearStorage, readItem, writeItem } from "../utils/storage";

// Handle adding an item to the grid
export const handleAddItem = (gridRef, syncRows) => () => {
  const added = gridRef.current.api.applyTransaction({
    add: [{ id: createRowId(), qty: 1, price: 0 }],
    addIndex: undefined,
  });

  // Save the new row right away
  syncRows();

  return added?.add?.[0]; // the grid's node for the new row
};

// Handle clearing all data
export const handleClearData = (gridRef, setState) => () => {
  const userConfirmed = window.confirm(
    "Clear this bill? This can't be undone. Item names you've used are kept on this device for suggestions."
  );

  if (!userConfirmed) return;

  const rowData = [];
  gridRef.current.api.forEachNode((node) => {
    rowData.push(node.data);
  });
  gridRef.current.api.applyTransaction({
    remove: rowData,
  });
  // Preferences and past item names, so they stay
  const kept = [
    "showItemCosts",
    "taxState",
    "savedTaxRates",
    PAST_NAMES_KEY,
  ].map((key) => [key, readItem(key)]);
  clearStorage();
  kept.forEach(([key, value]) => {
    if (value !== null) writeItem(key, value);
  });
  setState({ ...emptyBill, rowData: [] });
};

// Handle deselecting all rows in the grid
export const handleDeselectAll = (gridRef) => () => {
  gridRef.current.api.deselectAll();
};

// Handle removing selected rows from the grid
export const handleRemoveSelected = (gridRef, syncRows) => () => {
  const selectedData = gridRef.current.api.getSelectedRows();
  const count = selectedData.length;
  if (count === 0) return;

  const rows = count === 1 ? "row" : "rows";
  if (!window.confirm(`Delete ${count} selected ${rows}?`)) return;

  gridRef.current.api.applyTransaction({ remove: selectedData });

  // Recalculate totals
  syncRows();
};

// Change rows through the grid, which owns them, so a late sync can't undo it.
// The new row objects must keep their IDs.
const updateRows = (gridRef, syncRows, getChanges) => {
  const api = gridRef.current.api;
  api.stopEditing(); // keep anything still being typed
  api.applyTransaction({ update: getChanges(getRowData(api)) });
  syncRows();
};

// Set who shares one row
export const handleSetSharedBy = (gridRef, syncRows) => (rowId, sharedBy) => {
  updateRows(gridRef, syncRows, (rows) =>
    rows.filter((row) => row.id === rowId).map((row) => ({ ...row, sharedBy }))
  );
};

// Name one row, from a suggestion
export const handleSetName = (gridRef, syncRows) => (rowId, name) => {
  updateRows(gridRef, syncRows, (rows) =>
    rows.filter((row) => row.id === rowId).map((row) => ({ ...row, name }))
  );
};

// Take a person off every row
export const handleRemoveSharer = (gridRef, syncRows) => (personId) => {
  updateRows(gridRef, syncRows, (rows) =>
    removeFromRows(rows, personId).filter((row, i) => row !== rows[i])
  );
};

// Remove one row without asking
export const handleRemoveRow = (gridRef, syncRows) => (rowId) => {
  const node = gridRef.current.api.getRowNode(rowId);
  if (!node) return;
  gridRef.current.api.applyTransaction({ remove: [node.data] });
  syncRows();
};
