import { TextCellEditor } from "ag-grid-community";

// Item names: the keyboard says Next, and capitalizes each word
export class NameCellEditor extends TextCellEditor {
  init(params) {
    super.init(params);
    const input = this.eInput.getInputElement();
    input.setAttribute("enterkeyhint", "next");
    input.setAttribute("autocapitalize", "words");
    input.setAttribute("autocomplete", "off");
  }
}
