import { DecimalCellEditor } from "./DecimalCellEditor";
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

// Widths include the 8px gap drawn inside every column but the last
const numberColDef = {
  editable: true,
  cellEditor: DecimalCellEditor,
  valueParser: (params) => parseCellNumber(params.newValue),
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
    wrapText: true,
    autoHeight: true,
    cellClass: "name-cell",
  },
  { ...numberColDef, field: "price", width: 92 },
];
