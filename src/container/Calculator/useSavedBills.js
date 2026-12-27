import { useEffect, useState } from "react";
import { emptyBill, getRowData } from "../../utils/calculatorUtils";
import { clearedTax } from "../../utils/tax";
import {
  duplicateBill,
  isBlank,
  loadBills,
  newBillId,
  removeBill,
  updateBills,
} from "../../utils/savedBills";
import { loadOpenBill, persist } from "./billStore";

// Loads the open bill, saves it as it changes, and does what the Bills sheet
// asks. showBill puts another bill on screen.
export const useSavedBills = ({
  gridRef,
  state,
  patch,
  finishEditing,
  showBill,
}) => {
  const [saveFailed, setSaveFailed] = useState(false);
  // The bills sheet, with the list as it was read
  const [billsOpen, setBillsOpen] = useState(false);
  const [bills, setBills] = useState([]);

  useEffect(() => {
    const { id, bill, ok } = loadOpenBill();
    patch({ ...bill, billId: id, loaded: true });
    if (!ok) setSaveFailed(true);
  }, [patch]);

  // The bill saves itself as it changes, always together with its ID, so a late
  // save can't land in another bill. It waits for the load: StrictMode runs
  // effects twice, and the second load would otherwise read back an empty bill.
  useEffect(() => {
    if (!state.loaded) return;
    setSaveFailed(!persist(state.billId, state));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    state.loaded,
    state.billId,
    state.clearCount, // Clear All empties storage, so save again
    state.billName,
    state.rowData,
    state.people,
    state.taxPercentage,
    state.taxType,
    state.taxAmount,
    state.taxState,
    state.savedTaxRates,
    state.taxPercentEstimated,
    state.discountPercentage,
    state.tip,
    state.tipType,
    state.fees,
    state.splitDivisor,
    state.splitMode,
    state.showItemCosts,
  ]);

  const blankBill = () => ({ ...emptyBill, rowData: [], ...clearedTax(state) });

  // Saves what's on screen first, an open cell included, so the list is current
  const openBills = () => {
    finishEditing();
    const rowData = getRowData(gridRef.current.api);
    setSaveFailed(!persist(state.billId, { ...state, rowData }));
    setBills(loadBills()); // another tab may have changed it
    setBillsOpen(true);
  };

  const closeBills = () => setBillsOpen(false);

  // Another bill replaces the one on screen, so ask if that one isn't saved.
  // Saving again answers that, and works once there's room.
  const mayLeave = () => {
    const rowData = getRowData(gridRef.current.api);
    const current = { ...state, rowData };
    const ok = persist(state.billId, current);
    setSaveFailed(!ok);
    return (
      ok ||
      isBlank(current) ||
      window.confirm(
        "This bill isn't saved on this device. Leave it anyway? You'll lose it."
      )
    );
  };

  const newBill = () => {
    if (!mayLeave()) return;
    showBill(newBillId(), blankBill());
    closeBills();
  };

  const openBill = (id) => {
    const list = loadBills();
    const entry = list.find((other) => other.id === id);
    if (!entry) return setBills(list); // deleted in another tab
    if (id !== state.billId) {
      if (!mayLeave()) return;
      showBill(id, entry.bill);
    }
    closeBills();
  };

  // Both say whether it was saved
  const changeBills = (change) => {
    const { ok, bills: list } = updateBills(change);
    setBills(list);
    setSaveFailed(!ok);
    return ok;
  };
  const copyBill = (id) => changeBills((list) => duplicateBill(list, id));
  const deleteBill = (id) => {
    const ok = changeBills((list) => removeBill(list, id));
    if (ok && id === state.billId) showBill(newBillId(), blankBill());
    return ok;
  };

  return {
    saveFailed,
    billsOpen,
    bills,
    openBills,
    closeBills,
    newBill,
    openBill,
    copyBill,
    deleteBill,
  };
};
