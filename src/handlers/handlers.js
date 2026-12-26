import { createRowId, emptyBill } from "../utils/calculatorUtils";
import { clearStorage } from "../utils/storage";

// Handle adding an item to the grid
export const handleAddItem = (gridRef, calculateAll) => () => {
  gridRef.current.api.applyTransaction({
    add: [{ id: createRowId(), qty: 1, price: 0 }],
    addIndex: undefined,
  });

  // Save the new row right away
  calculateAll();
};

// Handle clearing all data
export const handleClearData = (gridRef, setState) => () => {
  const userConfirmed = window.confirm(
    "Are you sure you want to clear all data? This action cannot be undone."
  );

  if (!userConfirmed) return;

  const rowData = [];
  gridRef.current.api.forEachNode((node) => {
    rowData.push(node.data);
  });
  gridRef.current.api.applyTransaction({
    remove: rowData,
  });
  clearStorage();
  setState({ ...emptyBill, rowData: [] });
};

// Handle deselecting all rows in the grid
export const handleDeselectAll = (gridRef) => () => {
  gridRef.current.api.deselectAll();
};

// Handle removing selected rows from the grid
export const handleRemoveSelected = (gridRef, calculateAll) => () => {
  const selectedData = gridRef.current.api.getSelectedRows();
  const count = selectedData.length;
  if (count === 0) return;

  const rows = count === 1 ? "row" : "rows";
  if (!window.confirm(`Delete ${count} selected ${rows}?`)) return;

  gridRef.current.api.applyTransaction({ remove: selectedData });

  // Recalculate totals
  calculateAll();
};
