import React, { useState, useRef, useCallback, useEffect } from "react";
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
  handleClearData,
  handleDeselectAll,
  handleRemoveRow,
  handleRemoveSelected,
  handleRemoveSharer,
  handleSetName,
  handleSetSharedBy,
} from "../../handlers/handlers";

import {
  getRowData,
  calculateBill,
  calculateSplitShares,
  emptyBill,
  toNumber,
  parseSavedRows,
} from "../../utils/calculatorUtils";
import {
  addPeople,
  evenSplitCount,
  hasItems,
  joinNames,
  parsePeople,
  peopleFromOldBill,
  removePerson,
} from "../../utils/people";
import { summarizeSplit } from "../../utils/splitView";
import { keepCellOpen } from "../../utils/keepCellOpen";
import { isUntouched } from "../../utils/blankRow";
import { keepInView } from "../../utils/keepInView";
import { savePastNames } from "../../utils/pastNames";
import { useBlankRow } from "./useBlankRow";
import NameSuggestions from "./NameSuggestions";
import Header from "../Header/Header";
import BottomBar from "./BottomBar";
import PeopleSection from "./PeopleSection";
import SplitModeSection from "./SplitModeSection";
import WhoHadWhat from "./WhoHadWhat";
import WhoOwesWhat from "./WhoOwesWhat";
import BillCard from "./BillCard";
import { clearedTax, isTaxEstimated, parseSavedTax } from "../../utils/tax";
import { buildBillPdf } from "../../utils/billPdf";
import { loadPdfMake } from "../../utils/loadPdfMake";
import { readItem, writeItem } from "../../utils/storage";

// Whether the cell being edited is this column of the bottom row
const isLastRowCell = (api, cell, colId) =>
  cell?.column.getColId() === colId &&
  cell.rowIndex === api.getDisplayedRowCount() - 1;

// The bottom row, or the newest one if sorting moved it, when still untouched
const findUntouchedRow = (api) => {
  let newest;
  api.forEachNode((node) => (newest = node));
  const last = api.getDisplayedRowAtIndex(api.getDisplayedRowCount() - 1);
  return [last, newest].find((node) => node && isUntouched(node.data));
};

const Calculator = () => {
  const exportingRef = useRef(false);

  const handleExportPDF = async () => {
    if (exportingRef.current) return; // ignore double taps
    exportingRef.current = true;

    // Build before waiting, so the PDF shows the bill as it was when tapped.
    // Saves an open cell first, and reads and totals the rows from the grid.
    gridRef.current.api.stopEditing();
    blankRow.settle(true);
    const rowData = getRowData(gridRef.current.api);
    const { pdfFilename, docDefinition } = buildBillPdf(
      {
        ...state,
        rowData,
        ...calculateBill(rowData, state),
        taxEstimated: isTaxEstimated(state),
        tipPercentage: toNumber(state.tip),
        contributors: joinNames(state.people),
        splitDivisor: evenSplitCount(state.people, state.splitDivisor),
      },
      new Date()
    );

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
      pdfMake.createPdf(docDefinition).download(pdfFilename);
    } finally {
      exportingRef.current = false;
    }
  };

  // Load the PDF code shortly after startup so exporting is quick
  useEffect(() => {
    const timer = setTimeout(() => loadPdfMake().catch(() => {}), 2000);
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
    clearCount: 0,
    options: false,
  });

  const gridRef = useRef();
  const gridBoxRef = useRef();
  const addButtonRef = useRef();

  // The open cell, for the button under the rows and for scrolling
  const [openCell, setOpenCell] = useState(null);

  // Select shows the checkbox column, for deleting rows
  const [selecting, setSelecting] = useState(false);
  const [selectedCount, setSelectedCount] = useState(0);

  // Copy the rows from the grid into state and save them
  const syncRows = useCallback(() => {
    if (!gridRef.current) return;

    const rowData = getRowData(gridRef.current.api);
    setState((prevState) => ({ ...prevState, rowData }));
    writeItem("rowData", JSON.stringify(rowData));
    savePastNames(rowData);
  }, []);

  useEffect(() => {
    const billName = readItem("billName") || "";
    const rowData = parseSavedRows(readItem("rowData"));
    const discountPercentage = toNumber(readItem("discountPercentage"));
    const tax = parseSavedTax(readItem);
    const tip = toNumber(readItem("tip"));
    const splitDivisor = toNumber(readItem("splitDivisor"), 1);
    const tipType =
      readItem("tipType") === "percentage" ? "percentage" : "absolute";
    // Bills saved before the people list only have the contributors text
    const savedPeople = readItem("people");
    const people =
      savedPeople === null
        ? peopleFromOldBill(readItem("contributors"), splitDivisor)
        : parsePeople(savedPeople);
    const splitMode = readItem("splitMode") === "item" ? "item" : "even";
    const showItemCosts = readItem("showItemCosts") === "true";

    setState((prevState) => ({
      ...prevState,
      billName,
      people,
      rowData,
      discountPercentage,
      ...tax,
      tip,
      splitDivisor,
      tipType,
      splitMode,
      showItemCosts,
      loaded: true,
    }));
  }, []);

  // The saves wait for the load: StrictMode runs effects twice, and the second
  // load would otherwise read back an empty bill
  useEffect(() => {
    if (!state.loaded) return;
    writeItem("billName", state.billName);
    writeItem("rowData", JSON.stringify(state.rowData));
  }, [state.loaded, state.billName, state.rowData]);

  // Must stay below the load effect, which checks for a saved people list
  useEffect(() => {
    if (!state.loaded) return;
    writeItem("people", JSON.stringify(state.people));
    // Older versions of the app read this
    writeItem("contributors", joinNames(state.people));
  }, [state.loaded, state.people]);

  useEffect(() => {
    if (!state.loaded) return;
    writeItem("tipType", state.tipType);
    writeItem("discountPercentage", state.discountPercentage);
    writeItem("taxPercentage", state.taxPercentage);
    writeItem("taxType", state.taxType);
    writeItem("taxAmount", state.taxAmount);
    writeItem("taxState", state.taxState);
    writeItem("savedTaxRates", JSON.stringify(state.savedTaxRates));
    writeItem("taxPercentEstimated", state.taxPercentEstimated);
    writeItem("tip", state.tip);
    writeItem("splitDivisor", state.splitDivisor);
    writeItem("splitMode", state.splitMode);
    writeItem("showItemCosts", state.showItemCosts);
  }, [
    state.loaded,
    state.clearCount, // Clear All empties storage, so save again
    state.taxPercentage,
    state.taxType,
    state.taxAmount,
    state.taxState,
    state.savedTaxRates,
    state.taxPercentEstimated,
    state.discountPercentage,
    state.tip,
    state.tipType,
    state.splitDivisor,
    state.splitMode,
    state.showItemCosts,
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
    setState((prevState) => ({
      ...prevState,
      ...newState,
      ...clearedTax(prevState),
      clearCount: prevState.clearCount + 1,
    }));
  });
  const deselect = handleDeselectAll(gridRef);

  const onRemoveSelected = handleRemoveSelected(gridRef, syncRows);
  const blankRow = useBlankRow(gridRef, handleRemoveRow(gridRef, syncRows));
  const removeSharer = handleRemoveSharer(gridRef, syncRows);
  const setSharedBy = handleSetSharedBy(gridRef, syncRows);
  const setName = handleSetName(gridRef, syncRows);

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
    const isNext = isLastRowCell(api, api.getEditingCells()[0], "price");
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

  // A suggested name replaces what was typed, then on to the price
  const handlePickName = (name) => {
    const api = gridRef.current.api;
    const cell = api.getEditingCells()[0];
    if (!isLastRowCell(api, cell, "name")) return;
    const node = api.getDisplayedRowAtIndex(cell.rowIndex);
    flushSync(() => api.stopEditing(true)); // the part typed is never saved
    flushSync(() => setName(node.data.id, name));
    editCell(node.rowIndex, "price"); // sorting may have moved it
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
    const isLast = isLastRowCell(api, cell, "price");
    if (!cell || (colId === "price" && !isLast)) return; // just saves

    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    if (isLast) return handleAddButton();
    editCell(cell.rowIndex, colId === "name" ? "price" : "name");
  };

  const handleClearAll = () => {
    const api = gridRef.current.api;
    api.stopEditing(); // kept if the clear is cancelled
    // The grid reports that save too late, once the rows are gone
    savePastNames(getRowData(api));
    clearData();
  };

  const updateOpenCell = () => {
    const api = gridRef.current?.api;
    if (!api || api.isDestroyed()) return;
    const cell = api.getEditingCells()[0];
    const next = cell && {
      key: `${cell.rowIndex}:${cell.column.getColId()}`,
      isLastPrice: isLastRowCell(api, cell, "price"),
      isLastName: isLastRowCell(api, cell, "name"),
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
        />
        <main className="column calculator-container">
          <PeopleSection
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
            <NameSuggestions
              gridBoxRef={gridBoxRef}
              openCell={openCell}
              onPick={handlePickName}
            >
              <Button
                ref={addButtonRef}
                className={`add-item${isNext ? " is-next" : ""}`}
                fullWidth
                onMouseDown={keepCellOpen}
                onClick={handleAddButton}
              >
                {isNext ? "Next item" : "+ Add item"}
              </Button>
            </NameSuggestions>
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
            />
            {isShared && (
              <WhoOwesWhat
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
        />
      </div>
    </ThemeProvider>
  );
};

export default Calculator;
