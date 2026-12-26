import { DecimalCellEditor } from "./DecimalCellEditor";
import { NameCellEditor } from "./NameCellEditor";
import { parseCellNumber } from "../utils/calculatorUtils";

// Nothing to drag, so the header stays simple and the columns stay put
export const defaultColDef = { resizable: false, suppressMovable: true };

// Lets the grid keep its rows, and any open editor, when rowData is replaced
export const getRowId = (params) => params.data.id;

// Toggle the row from anywhere in the checkbox cell, so it's easy to tap
const toggleRow = ({ node, event }) => {
  if (event.target.closest(".ag-selection-checkbox")) return;
  node.setSelected(!node.isSelected());
};

// Delete and Backspace erase only inside an open box, so a stray key on a
// focused cell can't wipe it
const keepClosedCell = ({ editing, event }) =>
  !editing && (event.key === "Backspace" || event.key === "Delete");

// Cents, so 14.5 shows as 14.50. Only on screen: the box still opens with the
// value as typed. More decimals are left alone, as rounding them could show a
// different price from the one a line is worked out from.
export const formatPrice = ({ value }) => {
  const number = Number(value);
  const cents = Number((number * 100).toPrecision(15));
  const isPrice = String(value ?? "").trim() !== "" && Number.isInteger(cents);
  return isPrice ? number.toFixed(2) : value;
};

// Widths include the 8px gap drawn inside every column but the last
const numberColDef = {
  editable: true,
  cellEditor: DecimalCellEditor,
  valueParser: (params) => parseCellNumber(params.newValue),
  suppressKeyboardEvent: keepClosedCell,
};

export const columnDefs = [
  {
    colId: "select",
    headerName: "",
    checkboxSelection: true,
    width: 36,
    hide: true, // shown by Select
    sortable: false,
    cellClass: "select-cell",
    onCellClicked: toggleRow,
  },
  { ...numberColDef, field: "qty", headerName: "Qty", width: 52 },
  {
    field: "name",
    headerName: "Item",
    flex: 1,
    editable: true,
    cellEditor: NameCellEditor,
    suppressKeyboardEvent: keepClosedCell,
    wrapText: true,
    autoHeight: true,
    cellClass: "name-cell",
  },
  {
    ...numberColDef,
    field: "price",
    width: 92,
    valueFormatter: formatPrice,
  },
];
