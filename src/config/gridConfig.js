import { DecimalCellEditor } from "./DecimalCellEditor";
import { parseCellNumber } from "../utils/calculatorUtils";

export const defaultColDef = { resizable: true };

// Lets the grid keep its rows, and any open editor, when rowData is replaced
export const getRowId = (params) => params.data.id;

export const gridStyle = { height: "100%", width: "100%" };

// Toggle the row from anywhere in the checkbox cell, so it's easy to tap
const toggleRow = ({ node, event }) => {
  if (event.target.closest(".ag-selection-checkbox")) return;
  node.setSelected(!node.isSelected());
};

const numberColDef = {
  flex: 1,
  editable: true,
  cellEditor: DecimalCellEditor,
  valueParser: (params) => parseCellNumber(params.newValue),
};

export const columnDefs = [
  {
    colId: "select",
    headerName: "",
    checkboxSelection: true,
    width: 44,
    resizable: false,
    sortable: false,
    cellClass: "select-cell",
    onCellClicked: toggleRow,
  },
  { ...numberColDef, field: "qty", minWidth: 52 },
  {
    field: "name",
    flex: 3,
    editable: true,
    wrapText: true,
    autoHeight: true,
    resizable: true,
    cellClass: "name-cell",
  },
  { ...numberColDef, field: "price", minWidth: 92 },
];
