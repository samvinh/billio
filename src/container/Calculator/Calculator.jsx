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
import { canSharePdf } from "../../utils/sharePdf";
import { splitMessage } from "../../utils/splitMessage";
import { newBillId, removeBill, updateBills } from "../../utils/savedBills";
import { useExportPdf } from "./useExportPdf";
import { useSavedBills } from "./useSavedBills";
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

const Calculator = () => {
  // Phones that can share files get their share menu instead of a download
  const touch = useMediaQuery("(pointer: coarse)", { noSsr: true });
  const sharing = touch && canSharePdf();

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

  // Set some of the state, leaving the rest
  const patch = useCallback(
    (changes) => setState((prev) => ({ ...prev, ...changes })),
    []
  );

  // Copy the rows from the grid into state, which saves them
  const syncRows = useCallback(() => {
    if (!gridRef.current) return;
    patch({ rowData: getRowData(gridRef.current.api) });
  }, [patch]);

  const handleBillNameChange = (e) => patch({ billName: e.target.value });

  const handleAddPeople = (text) =>
    setState((prev) => ({ ...prev, people: addPeople(prev.people, text) }));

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
    setState((prev) => ({
      ...prev,
      people: removePerson(prev.people, person.id),
    }));
  };

  const handleToggleOptions = () =>
    setState((prev) => ({ ...prev, options: !prev.options }));

  const addItem = handleAddItem(gridRef, syncRows);
  const clearData = handleClearData(gridRef, (newState) => {
    // Its saved copy goes too, and what follows is a new bill
    updateBills((list) => removeBill(list, state.billId));
    const billId = newBillId();
    setState((prev) => ({
      ...prev,
      ...newState,
      ...clearedTax(prev),
      billId,
      clearCount: prev.clearCount + 1,
    }));
  });
  const deselect = handleDeselectAll(gridRef);

  const removeSelected = handleRemoveSelected(gridRef, syncRows);
  const blankRow = useBlankRow(gridRef, handleRemoveRow(gridRef, syncRows));
  const removeSharer = handleRemoveSharer(gridRef, syncRows);
  const setSharedBy = handleSetSharedBy(gridRef, syncRows);
  const addReceipt = handleAddReceipt(gridRef, syncRows);

  // Saves an open cell, and drops a blank row added by Next item
  const finishEditing = () => {
    gridRef.current.api.stopEditing();
    blankRow.settle(true);
  };

  const handleExportPDF = useExportPdf({
    gridRef,
    state,
    finishEditing,
    share: sharing,
  });

  const setSelectMode = (on) => {
    const api = gridRef.current.api;
    finishEditing();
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
    finishEditing();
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
    setState((prev) => ({ ...rememberRate(prev), ...settings }));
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
    removeSelected();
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
    const api = gridRef.current.api;
    setSelectMode(false);
    const old = [];
    api.forEachNode((node) => old.push(node.data));
    api.applyTransaction({ remove: old });
    api.applyTransaction({ add: next.rowData });
    setOpenCell(null);
    setState((prev) => ({
      ...rememberRate(prev),
      ...next,
      billId,
      options: false,
      clearCount: prev.clearCount + 1, // closes what was opened
    }));
  };

  const {
    saveFailed,
    billsOpen,
    bills,
    openBills,
    closeBills,
    newBill,
    openBill,
    copyBill,
    deleteBill,
  } = useSavedBills({ gridRef, state, patch, finishEditing, showBill });

  // Asked at the tap, so read the rows from the grid
  const getSplitText = () =>
    splitMessage({ ...state, rowData: getRowData(gridRef.current.api) });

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
  const textSplit = <TextSplit message={message} getText={getSplitText} />;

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
                  onChange={(splitMode) => patch({ splitMode })}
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
              onChange={setState}
              textSplit={!isShared && textSplit}
            />
            {isShared && (
              <WhoOwesWhat
                key={state.clearCount}
                textSplit={textSplit}
                shares={split.shares}
                byItem={byItem}
                showItemCosts={state.showItemCosts}
                onShowItemCostsChange={(showItemCosts) =>
                  patch({ showItemCosts })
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
          onClose={closeBills}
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
