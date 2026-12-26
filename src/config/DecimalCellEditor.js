import { TextCellEditor } from "ag-grid-community";

// Text editor that opens the number pad on phones
export class DecimalCellEditor extends TextCellEditor {
  init(params) {
    super.init(params);
    this.eInput.getInputElement().inputMode = "decimal";
  }
}
