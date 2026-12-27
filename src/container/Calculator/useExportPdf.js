import { useRef } from "react";
import {
  calculateBill,
  getRowData,
  toNumber,
} from "../../utils/calculatorUtils";
import { evenSplitCount } from "../../utils/people";
import { isTaxEstimated } from "../../utils/tax";
import { buildBillPdf } from "../../utils/billPdf";
import { deliverPdf } from "../../utils/sharePdf";
import { loadPdfMake } from "../../utils/loadPdfMake";

// What the Export or Share PDF button does
export const useExportPdf = ({ gridRef, state, finishEditing, share }) => {
  const exportingRef = useRef(false);

  return async () => {
    if (exportingRef.current) return; // ignore double taps
    exportingRef.current = true;

    // Build before waiting, so the PDF shows the bill as it was when tapped.
    // Saves an open cell first, and reads and totals the rows from the grid.
    finishEditing();
    const rowData = getRowData(gridRef.current.api);
    const snapshot = {
      ...state,
      rowData,
      ...calculateBill(rowData, state),
      taxEstimated: isTaxEstimated(state),
      tipPercentage: toNumber(state.tip),
      splitDivisor: evenSplitCount(state.people, state.splitDivisor),
    };
    const now = new Date();
    const build = () => buildBillPdf(snapshot, now);

    try {
      let pdfMake;
      try {
        pdfMake = await loadPdfMake();
      } catch {
        window.alert(
          "The PDF couldn't be created. Please check your connection and try again."
        );
        return;
      }
      await deliverPdf({
        pdfMake,
        makeDefinition: () => build().docDefinition,
        filename: build().pdfFilename,
        share,
      });
    } finally {
      exportingRef.current = false;
    }
  };
};
