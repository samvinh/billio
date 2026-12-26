import React, { useState, useRef, useCallback, useEffect } from "react";
import useMediaQuery from "@mui/material/useMediaQuery";
import { flushSync } from "react-dom";
import { AgGridReact } from "ag-grid-react";
import Button from "@mui/material/Button";

import "ag-grid-community/styles/ag-grid.css"; // Core grid CSS, always needed
import "ag-grid-community/styles/ag-theme-alpine.css"; // Optional theme CSS
import "./Calculator.css";

import { ThemeProvider } from "@mui/material/styles";
import theme from "../../themes/themes";
import {
  defaultColDef,
  getRowId,
  columnDefs,
} from "../../config/gridConfig";
import {
  handleAddItem,
  handleAddReceipt,
  handleClearData,
  handleDeselectAll,
  handleRemoveRow,
  handleRemoveSelected,
  handleRemoveSharer,
  handleSetSharedBy,
} from "../../handlers/handlers";

import {
  getRowData,
  calculateBill,
  calculateSplitShares,
  emptyBill,
  toNumber,
} from "../../utils/calculatorUtils";
import {
  addPeople,
  evenSplitCount,
  hasItems,
  removePerson,
} from "../../utils/people";
import { summarizeSplit } from "../../utils/splitView";
import { keepCellOpen } from "../../utils/keepCellOpen";
import { isUntouched } from "../../utils/blankRow";
import { keepInView } from "../../utils/keepInView";
import { useBlankRow } from "./useBlankRow";
import Header from "../Header/Header";
import BottomBar from "./BottomBar";
import PeopleSection from "./PeopleSection";
import SplitModeSection from "./SplitModeSection";
import WhoHadWhat from "./WhoHadWhat";
import WhoOwesWhat from "./WhoOwesWhat";
import BillCard from "./BillCard";
import { clearedTax, isTaxEstimated, rememberRate } from "../../utils/tax";
import { planReceipt } from "../../utils/receiptReview";
import { buildBillPdf } from "../../utils/billPdf";
import { canSharePdf, deliverPdf } from "../../utils/sharePdf";
import { splitMessage } from "../../utils/splitMessage";
import {
  duplicateBill,
  isBlank,
  loadBills,
  newBillId,
  removeBill,
  updateBills,
} from "../../utils/savedBills";
import { asShown, loadOpenBill, persist } from "./billStore";
import BillsSheet from "./BillsSheet";
import TextSplit from "./TextSplit";
import { loadPdfMake } from "../../utils/loadPdfMake";

// Whether the price of the bottom row is the cell being edited
const isLastPrice = (api, cell) =>
  cell?.column.getColId() === "price" &&
  cell.rowIndex === api.getDisplayedRowCount() - 1;

// The bottom row, or the newest one if sorting moved it, when still untouched
const findUntouchedRow = (api) => {
  let newest;
  api.forEachNode((node) => (newest = node));
  const last = api.getDisplayedRowAtIndex(api.getDisplayedRowCount() - 1);
  return [last, newest].find((node) => node && isUntouched(node.data));
};

// Kept out of the first load, as most bills are typed in
const loadReceiptSheet = () => import("./PasteReceipt");
const loadBillLink = () => import("../../utils/billLink");

const COPY_NOTE =
  "This is your copy. Changes here won't change the original.";

const Notice = ({ children, onClose }) => (
  <div className="notice">
    <p>{children}</p>
    <Button className="text-action" onClick={onClose}>
      Close
    </Button>
  </div>
);

const Calculator = () => {
  const exportingRef = useRef(false);

  // Phones that can share files get their share menu instead of a download
  const touch = useMediaQuery("(pointer: coarse)", { noSsr: true });
  const sharing = touch && canSharePdf();

  const handleExportPDF = async () => {
    if (exportingRef.current) return; // ignore double taps
    exportingRef.current = true;

    // Build before waiting, so the PDF shows the bill as it was when tapped.
    // Saves an open cell first, and reads and totals the rows from the grid.
    gridRef.current.api.stopEditing();
    blankRow.settle(true);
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
        share: sharing,
      });
    } finally {
      exportingRef.current = false;
    }
  };

  // Load the PDF and receipt code shortly after startup so both are quick
  useEffect(() => {
    const timer = setTimeout(() => {
      loadPdfMake().catch(() => {});
      loadReceiptSheet().catch(() => {});
    }, 2000);
    return () => clearTimeout(timer);
  }, []);

  const [state, setState] = useState({
    ...emptyBill,
    // Preferences, so not part of emptyBill
    showItemCosts: false,
    taxState: "",
    savedTaxRates: {},
    pendingRateState: "", // a typed rate not yet remembered; never stored
    loaded: false, // nothing is saved until the saved bill has been read
    billId: "", // the saved bill this is
    fromLink: "", // set when it's a copy made from a link
    noteClosed: false, // the line saying so
    clearCount: 0,
    options: false,
  });

  const gridRef = useRef();
  const gridBoxRef = useRef();
  const addButtonRef = useRef();
  const pasteButtonRef = useRef();
  const scanButtonRef = useRef();
  const photoInputRef = useRef();
  const openerRef = useRef(); // the button the sheet came from

  // The paste receipt sheet: its component once loaded, until it has closed
  const [ReceiptSheet, setReceiptSheet] = useState(null);
  const [receiptOpen, setReceiptOpen] = useState(false);
  const [photo, setPhoto] = useState(null); // { file }, new at each pick

  // The open cell, for the button under the rows and for scrolling
  const [openCell, setOpenCell] = useState(null);

  // Select shows the checkbox column, for deleting rows
  const [selecting, setSelecting] = useState(false);
  const [selectedCount, setSelectedCount] = useState(0);

  const [saveFailed, setSaveFailed] = useState(false);
  // Links: the code for them, and what to say about one that was opened
  const linkCode = useRef();
  const handleLink = useRef();
  const [gridReady, setGridReady] = useState(false);
  const [linkFailed, setLinkFailed] = useState(false);
  const [said, setSaid] = useState(""); // for screen readers, once
  // The bills sheet, with the list as it was read
  const [billsOpen, setBillsOpen] = useState(false);
  const [bills, setBills] = useState([]);

  // Copy the rows from the grid into state, which saves them
  const syncRows = useCallback(() => {
    if (!gridRef.current) return;

    const rowData = getRowData(gridRef.current.api);
    setState((prevState) => ({ ...prevState, rowData }));
  }, []);

  useEffect(() => {
    const { id, bill, ok } = loadOpenBill();
    setState((prevState) => ({
      ...prevState,
      ...bill,
      billId: id,
      loaded: true,
    }));
    if (!ok) setSaveFailed(true);
  }, []);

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
    state.fromLink,
    state.noteClosed,
  ]);

  const handleBillNameChange = (e) =>
    setState((prevState) => ({ ...prevState, billName: e.target.value }));

  const handleAddPeople = (text) =>
    setState((prevState) => ({
      ...prevState,
      people: addPeople(prevState.people, text),
    }));

  const handleRemovePerson = (person) => {
    const api = gridRef.current.api;
    api.stopEditing();
    if (hasItems(getRowData(api), person.id)) {
      const confirmed = window.confirm(
        `Remove ${person.name}? Items only they had will go back to everyone.`
      );
      if (!confirmed) return;
      removeSharer(person.id);
    }
    setState((prevState) => ({
      ...prevState,
      people: removePerson(prevState.people, person.id),
    }));
  };

  const handleToggleOptions = () =>
    setState((prevState) => ({ ...prevState, options: !prevState.options }));

  const addItem = handleAddItem(gridRef, syncRows);
  const clearData = handleClearData(gridRef, (newState) => {
    // Its saved copy goes too, and what follows is a new bill
    updateBills((list) => removeBill(list, state.billId));
    const billId = newBillId();
    setState((prevState) => ({
      ...prevState,
      ...newState,
      ...clearedTax(prevState),
      billId,
      fromLink: "",
      noteClosed: false,
      clearCount: prevState.clearCount + 1,
    }));
  });
  const deselect = handleDeselectAll(gridRef);

  const onRemoveSelected = handleRemoveSelected(gridRef, syncRows);
  const blankRow = useBlankRow(gridRef, handleRemoveRow(gridRef, syncRows));
  const removeSharer = handleRemoveSharer(gridRef, syncRows);
  const setSharedBy = handleSetSharedBy(gridRef, syncRows);
  const addReceipt = handleAddReceipt(gridRef, syncRows);

  const setSelectMode = (on) => {
    const api = gridRef.current.api;
    api.stopEditing();
    blankRow.settle(true);
    if (!on) deselect();
    api.setColumnsVisible(["select"], on);
    setSelecting(on);
    setSelectedCount(0);
  };

  // Buttons below the items: an open cell keeps focus on the press, and is
  // saved before the tap does its work
  const isButton = (e) => e.target.closest("button, label, .MuiSwitch-root");
  const handleSectionsMouseDown = (e) => {
    if (isButton(e)) keepCellOpen(e);
  };
  const handleSectionsClick = (e) => {
    if (isButton(e)) gridRef.current.api.stopEditing();
  };

  const openReceipt = async (file) => {
    gridRef.current.api.stopEditing();
    blankRow.settle(true);
    try {
      const { default: Sheet } = await loadReceiptSheet();
      setReceiptSheet(() => Sheet);
      setPhoto(file ? { file } : null);
      setReceiptOpen(true);
    } catch {
      window.alert(
        `${
          file ? "Scan" : "Paste"
        } receipt couldn't be opened. Please check your connection and try again.`
      );
    }
  };

  // The phone's own picker. Nothing changes until a photo is chosen.
  const pickPhoto = () => photoInputRef.current.click();
  const handlePhoto = (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // so the same photo can be picked again
    if (!file) return;
    if (!receiptOpen) openerRef.current = scanButtonRef;
    openReceipt(file);
  };

  // All at once: the rows through the grid, then tax, tip and discount
  const handleReceipt = (values, keep) => {
    if (!receiptOpen) return; // ignore double taps
    const api = gridRef.current.api;
    const { rows, settings } = planReceipt(
      values,
      getRowData(api),
      state,
      keep
    );
    addReceipt(rows, findUntouchedRow(api)?.data);
    setState((prevState) => ({ ...rememberRate(prevState), ...settings }));
    setReceiptOpen(false);
  };

  const handleReceiptGone = () => {
    setReceiptSheet(null); // drops the pasted text
    setPhoto(null);
    openerRef.current?.current?.focus({ preventScroll: true });
  };

  const handleSelectButton = () => {
    if (!selecting || selectedCount === 0) return setSelectMode(!selecting);
    gridRef.current.api.stopEditing();
    onRemoveSelected();
    // Ticks left over mean the delete was cancelled
    if (gridRef.current.api.getSelectedRows().length === 0) {
      setSelectMode(false);
    }
  };

  const hasRows = state.rowData.length > 0;

  // Clear all can empty the list while selecting
  useEffect(() => {
    if (hasRows || !selecting) return;
    gridRef.current.api.setColumnsVisible(["select"], false);
    setSelecting(false);
    setSelectedCount(0);
  }, [hasRows, selecting]);

  // Everything here happens at once, within the tap or key press, so that a
  // phone opens its keyboard, or keeps it up
  const editCell = (rowIndex, colKey) => {
    const api = gridRef.current.api;
    flushSync(() => api.stopEditing()); // keep anything still being typed
    flushSync(() => api.startEditingCell({ rowIndex, colKey }));
    const input = gridBoxRef.current.querySelector(
      ".ag-cell-inline-editing input"
    );
    input?.focus();
    input?.select();
  };

  // "+ Add item", or "Next item" while the bottom row's price is open
  const handleAddButton = () => {
    const api = gridRef.current.api;
    const isNext = isLastPrice(api, api.getEditingCells()[0]);
    flushSync(() => api.stopEditing());
    let node = findUntouchedRow(api); // no piles of blank rows
    if (!node) {
      flushSync(() => {
        node = addItem();
      });
      if (isNext) blankRow.watch(node.id);
    }
    editCell(node.rowIndex, "name");
  };

  // Return moves along: qty, name, price, and from the bottom row to a new one.
  // Caught before the grid sees it, which would only close the box.
  const handleGridKeyDown = (e) => {
    if (!e.target.closest(".ag-cell-inline-editing")) return;
    // Escape leaves a row added by Next item, once the grid has cancelled
    if (e.key === "Escape") return void setTimeout(blankRow.settle, 0, true);
    if (e.key !== "Enter") return;
    // Return is choosing a word, not finishing the box
    if (e.nativeEvent.isComposing || e.keyCode === 229) {
      return e.stopPropagation();
    }
    const api = gridRef.current.api;
    const cell = api.getEditingCells()[0];
    const colId = cell?.column.getColId();
    const isLast = isLastPrice(api, cell);
    if (!cell || (colId === "price" && !isLast)) return; // just saves

    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    if (isLast) return handleAddButton();
    editCell(cell.rowIndex, colId === "name" ? "price" : "name");
  };

  const handleClearAll = () => {
    gridRef.current.api.stopEditing(); // kept if the clear is cancelled
    clearData();
  };

  // Put another bill on screen. The one there has already been saved.
  const showBill = (billId, next) => {
    setLinkFailed(false);
    setSaid("");
    const api = gridRef.current.api;
    setSelectMode(false);
    const old = [];
    api.forEachNode((node) => old.push(node.data));
    api.applyTransaction({ remove: old });
    api.applyTransaction({ add: next.rowData });
    setOpenCell(null);
    setState((prevState) => ({
      ...rememberRate(prevState),
      ...next,
      billId,
      options: false,
      clearCount: prevState.clearCount + 1, // closes what was opened
    }));
  };

  const blankBill = () => ({
    ...emptyBill,
    rowData: [],
    ...clearedTax(state),
    fromLink: "",
    noteClosed: false,
  });

  // Saves what's on screen first, an open cell included, so the list is current
  const openBills = () => {
    const api = gridRef.current.api;
    api.stopEditing();
    blankRow.settle(true);
    const rowData = getRowData(api);
    setSaveFailed(!persist(state.billId, { ...state, rowData }));
    setBills(loadBills()); // another tab may have changed it
    setBillsOpen(true);
  };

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
    setBillsOpen(false);
  };

  const openBill = (id) => {
    const list = loadBills();
    const entry = list.find((other) => other.id === id);
    if (!entry) return setBills(list); // deleted in another tab
    if (id !== state.billId) {
      if (!mayLeave()) return;
      showBill(id, asShown(entry));
    }
    setBillsOpen(false);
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

  // Asked at the tap, so read the rows from the grid. The link is made there
  // and then too, as waiting would stop the share menu from opening.
  const getSplitText = () => {
    const bill = { ...state, rowData: getRowData(gridRef.current.api) };
    const text = splitMessage(bill);
    const { origin, pathname } = window.location;
    const link =
      text &&
      linkCode.current?.makeLink(bill, state.billId, origin + pathname);
    return link ? `${text}\n\nOpen the bill:\n${link}` : text;
  };

  // Show the bill in a link: their own, the copy made before, or a new copy.
  // The bill on screen is saved first.
  const openLink = async (hash) => {
    let code;
    try {
      code = await loadBillLink();
    } catch {
      window.alert(
        "The link couldn't be opened. Please check your connection and reload."
      );
      return;
    }
    // Out of the address, so a reload or a shared address doesn't bring it back
    const done = () => {
      const { pathname, search } = window.location;
      window.history.replaceState(null, "", pathname + search);
    };
    handleLink.current(code, hash, done);
  };

  // Runs with the state as it is once the code has loaded
  handleLink.current = (code, hash, done) => {
    if (window.location.hash !== hash) return; // already handled
    done();
    const found = code.readLink(hash);
    setBillsOpen(false);
    setReceiptOpen(false);
    if (!found) {
      setLinkFailed(true);
      setSaid("This link didn't work. Ask for a new one.");
      return;
    }
    setLinkFailed(false);

    const { id, key, bill } = found;
    gridRef.current.api.stopEditing();
    blankRow.settle(true);
    const list = loadBills();
    const entry =
      list.find((other) => other.id === id) ||
      list.find((other) => other.fromLink === key);
    const isOpen = entry
      ? entry.id === state.billId
      : id === state.billId || key === state.fromLink;
    // The line about a copy is read out unless there's none to show
    const before = entry || (isOpen && state);
    const hasNote = before
      ? Boolean(before.fromLink) && !before.noteClosed
      : true;
    if (!isOpen) {
      if (!mayLeave()) return;
      if (entry) {
        showBill(entry.id, asShown(entry));
      } else {
        const billId = newBillId();
        const copy = { ...blankBill(), ...bill, fromLink: key };
        setSaveFailed(!persist(billId, { ...state, ...copy }));
        showBill(billId, copy);
      }
    }
    setSaid(hasNote ? COPY_NOTE : "");
  };

  // A link the app was opened with, or one followed while it's open
  useEffect(() => {
    if (!state.loaded || !gridReady) return;
    const follow = () => {
      const { hash } = window.location;
      if (hash.startsWith("#b=")) openLink(hash);
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.loaded, gridReady]);

  const updateOpenCell = () => {
    const api = gridRef.current?.api;
    if (!api || api.isDestroyed()) return;
    const cell = api.getEditingCells()[0];
    const next = cell && {
      key: `${cell.rowIndex}:${cell.column.getColId()}`,
      isLastPrice: isLastPrice(api, cell),
    };
    setOpenCell(next || null);
  };

  const onCellEditingStopped = () => {
    syncRows();
    updateOpenCell();
  };

  const openCellKey = openCell?.key;
  useEffect(() => {
    if (!openCellKey) return;
    return keepInView(() => ({
      row: gridBoxRef.current
        ?.querySelector(".ag-cell-inline-editing")
        ?.closest(".ag-row"),
      button: addButtonRef.current,
      bar: document.querySelector(".bottom-bar"),
    }));
  }, [openCellKey]);
  const isNext = Boolean(openCell?.isLastPrice);

  // Save the open cell before a tap on another one starts a new edit
  const handleGridClick = (e) => {
    if (!e.target.closest(".ag-cell-inline-editing")) {
      gridRef.current?.api?.stopEditing();
    }
  };

  const bill = calculateBill(state.rowData, state);
  const message = splitMessage(state);
  // Loaded ahead, so that the link is ready at the tap
  const hasMessage = Boolean(message);
  useEffect(() => {
    if (!hasMessage) return;
    loadBillLink()
      .then((code) => (linkCode.current = code))
      .catch(() => {}); // the text goes without a link
  }, [hasMessage]);
  const splitDivisor = evenSplitCount(
    state.people,
    toNumber(state.splitDivisor, 1)
  );
  // With two or more people, their own section replaces the split lines
  const isShared = state.people.length >= 2;
  const byItem = state.splitMode === "item";
  const split = isShared ? summarizeSplit({ ...state, bill }) : null;
  const shares =
    !isShared && splitDivisor > 1
      ? calculateSplitShares(bill.total, splitDivisor)
      : [];

  return (
    <ThemeProvider theme={theme}>
      <div className="calculator">
        <Header
          billName={state.billName}
          onBillNameChange={handleBillNameChange}
          onClear={handleClearAll}
          onBills={openBills}
        />
        <main className="column calculator-container">
          <p
            className={saveFailed ? "save-warning" : "visually-hidden"}
            role="status"
          >
            {saveFailed ? "This bill can't be saved on this device." : ""}
          </p>
          <p className="visually-hidden" role="status">
            {said}
          </p>
          {linkFailed && (
            <Notice onClose={() => setLinkFailed(false)}>
              This link didn't work. Ask for a new one.
            </Notice>
          )}
          {state.fromLink && !state.noteClosed && (
            <Notice
              onClose={() =>
                setState((prevState) => ({ ...prevState, noteClosed: true }))
              }
            >
              {COPY_NOTE}
            </Notice>
          )}
          <PeopleSection
            key={`people-${state.clearCount}`}
            people={state.people}
            onAdd={handleAddPeople}
            onRemove={handleRemovePerson}
          />
          <section className="card" aria-labelledby="items-label">
            <div className="items-heading">
              <h2 id="items-label" className="card-title">
                Items
              </h2>
              {hasRows && (
                <div className="items-actions">
                  {selectedCount > 0 && (
                    <Button
                      className="text-action"
                      onMouseDown={keepCellOpen}
                      onClick={() => setSelectMode(false)}
                    >
                      Cancel
                    </Button>
                  )}
                  <Button
                    className={`text-action${
                      selectedCount > 0 ? " is-delete" : ""
                    }`}
                    onMouseDown={keepCellOpen}
                    onClick={handleSelectButton}
                  >
                    {!selecting
                      ? "Select"
                      : selectedCount > 0
                      ? `Delete ${selectedCount}`
                      : "Done"}
                  </Button>
                </div>
              )}
            </div>
            {!hasRows && <p className="no-items">No items yet</p>}
            {/* Kept mounted when empty: the grid owns the rows */}
            <div
              ref={gridBoxRef}
              onKeyDownCapture={handleGridKeyDown}
              className={`ag-theme-alpine items-grid${
                hasRows ? "" : " is-empty"
              }`}
              onClickCapture={handleGridClick}
            >
              <AgGridReact
                ref={gridRef}
                onGridReady={() => setGridReady(true)}
                rowData={state.rowData}
                getRowId={getRowId}
                columnDefs={columnDefs}
                defaultColDef={defaultColDef}
                domLayout={"autoHeight"}
                headerHeight={28}
                rowHeight={52}
                rowSelection="multiple"
                suppressRowClickSelection={true}
                suppressNoRowsOverlay={true}
                animateRows={true}
                stopEditingWhenCellsLoseFocus={true}
                onCellEditingStarted={updateOpenCell}
                onCellEditingStopped={onCellEditingStopped}
                onModelUpdated={updateOpenCell}
                onSelectionChanged={(e) =>
                  setSelectedCount(e.api.getSelectedRows().length)
                }
                singleClickEdit={true}
              ></AgGridReact>
            </div>
            <Button
              ref={addButtonRef}
              className={`add-item${isNext ? " is-next" : ""}`}
              fullWidth
              onMouseDown={keepCellOpen}
              onClick={handleAddButton}
            >
              {isNext ? "Next item" : "+ Add item"}
            </Button>
            {!selecting && (
              <div className="receipt-starts">
                <Button
                  ref={scanButtonRef}
                  className="text-action scan-receipt"
                  onMouseDown={keepCellOpen}
                  onClick={pickPhoto}
                >
                  Scan receipt
                </Button>
                <Button
                  ref={pasteButtonRef}
                  className="text-action paste-receipt"
                  onMouseDown={keepCellOpen}
                  onClick={() => {
                    openerRef.current = pasteButtonRef;
                    openReceipt();
                  }}
                >
                  Paste receipt
                </Button>
              </div>
            )}
            <input
              ref={photoInputRef}
              className="photo-input"
              type="file"
              accept="image/*"
              hidden
              onChange={handlePhoto}
            />
          </section>
          <div
            className="after-items"
            onMouseDown={handleSectionsMouseDown}
            onClickCapture={handleSectionsClick}
          >
            {isShared && (
              <section className="card" aria-labelledby="split-mode-label">
                <h2 id="split-mode-label" className="card-title">
                  Split the bill
                </h2>
                <SplitModeSection
                  splitMode={state.splitMode}
                  onChange={(splitMode) =>
                    setState((prevState) => ({ ...prevState, splitMode }))
                  }
                />
                {byItem && (
                  <WhoHadWhat
                    key={state.clearCount}
                    items={split.items}
                    people={state.people}
                    onChange={setSharedBy}
                  />
                )}
              </section>
            )}
            <BillCard
              bill={state}
              amounts={bill}
              open={state.options}
              onToggle={handleToggleOptions}
              splitDivisor={splitDivisor}
              shares={shares}
              onChange={(change) => setState(change)}
              textSplit={!isShared && <TextSplit message={message} getText={getSplitText} />}
            />
            {isShared && (
              <WhoOwesWhat
                key={state.clearCount}
                textSplit={<TextSplit message={message} getText={getSplitText} />}
                shares={split.shares}
                byItem={byItem}
                showItemCosts={state.showItemCosts}
                onShowItemCostsChange={(showItemCosts) =>
                  setState((prevState) => ({ ...prevState, showItemCosts }))
                }
              />
            )}
          </div>
        </main>
        <BottomBar
          total={bill.total}
          estimated={isTaxEstimated(state)}
          ready={state.loaded}
          onExport={handleExportPDF}
          share={sharing}
        />
        <BillsSheet
          open={billsOpen}
          bills={bills}
          currentId={state.billId}
          saveFailed={saveFailed}
          onNew={newBill}
          onOpen={openBill}
          onCopy={copyBill}
          onDelete={deleteBill}
          onClose={() => setBillsOpen(false)}
        />
        {ReceiptSheet && (
          <ReceiptSheet
            open={receiptOpen}
            photo={photo}
            onPickPhoto={pickPhoto}
            bill={state}
            rows={state.rowData}
            onAdd={handleReceipt}
            onClose={() => setReceiptOpen(false)}
            onExited={handleReceiptGone}
          />
        )}
      </div>
    </ThemeProvider>
  );
};

export default Calculator;
