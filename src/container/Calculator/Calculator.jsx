import React, { useState, useRef, useCallback, useEffect } from "react";
import { AgGridReact } from "ag-grid-react";
import Typography from "@mui/material/Typography";
import Collapse from "@mui/material/Collapse";
import Button from "@mui/material/Button";
import AddIcon from "@mui/icons-material/Add";
import IconButton from "@mui/material/IconButton";
import FileDownloadIcon from "@mui/icons-material/FileDownload";
import LightbulbIcon from "@mui/icons-material/Lightbulb";
import ClearIcon from "@mui/icons-material/Clear";
import DeleteIcon from "@mui/icons-material/Delete";
import TuneIcon from "@mui/icons-material/Tune";
import TextField from "@mui/material/TextField";
import InputAdornment from "@mui/material/InputAdornment";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import { isMobile } from "react-device-detect";

import "ag-grid-community/styles/ag-grid.css"; // Core grid CSS, always needed
import "ag-grid-community/styles/ag-theme-alpine.css"; // Optional theme CSS
import "./Calculator.css";

import { ThemeProvider } from "@mui/material/styles";
import theme from "../../themes/themes";
import {
  defaultColDef,
  getRowId,
  gridStyle,
  columnDefs,
} from "../../config/gridConfig";
import {
  handleAddItem,
  handleClearData,
  handleDeselectAll,
  handleRemoveSelected,
  handleRemoveSharer,
  handleSetSharedBy,
} from "../../handlers/handlers";

import {
  getRowData,
  calculateBill,
  calculateSplitShares,
  describeShare,
  emptyBill,
  parseNumberInput,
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
import PeopleSection from "./PeopleSection";
import SplitModeSection from "./SplitModeSection";
import WhoHadWhat from "./WhoHadWhat";
import WhoOwesWhat from "./WhoOwesWhat";
import TaxSection from "./TaxSection";
import {
  changeTaxType,
  chooseState,
  clearedTax,
  isTaxEstimated,
  parseSavedTax,
  rememberRate,
  restoreAverage,
  typeTaxAmount,
  typeTaxPercentage,
} from "../../utils/tax";
import { buildBillPdf } from "../../utils/billPdf";
import { loadPdfMake } from "../../utils/loadPdfMake";
import { readItem, writeItem } from "../../utils/storage";

const Calculator = () => {
  const exportingRef = useRef(false);

  const handleExportPDF = async () => {
    if (exportingRef.current) return; // ignore double taps
    exportingRef.current = true;

    // Build before waiting, so the PDF shows the bill as it was when tapped.
    // Totalled again here so they match the rows even before a sync.
    const { pdfFilename, docDefinition } = buildBillPdf(
      {
        ...state,
        ...calculateBill(state.rowData, state),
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

  const [showHelpText, setShowHelpText] = useState(false);

  const toggleHelpText = () => {
    setShowHelpText((prev) => !prev);
  };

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

  // Copy the rows from the grid into state and save them
  const syncRows = useCallback(() => {
    if (!gridRef.current) return;

    const rowData = getRowData(gridRef.current.api);
    setState((prevState) => ({ ...prevState, rowData }));
    writeItem("rowData", JSON.stringify(rowData));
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

  // Apply one of the tax functions to the latest state
  const updateTax = (change, value) =>
    setState((prevState) => change(prevState, value));

  const handleDiscountPercentageChange = (e) =>
    setState((prevState) => ({
      ...prevState,
      discountPercentage: parseNumberInput(e.target.value),
    }));

  const handleTipChange = (e) =>
    setState((prevState) => ({
      ...prevState,
      tip: parseNumberInput(e.target.value),
    }));

  const handleSplitDivisorChange = (e) =>
    setState((prevState) => ({
      ...prevState,
      splitDivisor: parseNumberInput(parseInt(e.target.value, 10)),
    }));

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
  const removeSharer = handleRemoveSharer(gridRef, syncRows);
  const setSharedBy = handleSetSharedBy(gridRef, syncRows);

  const onCellEditingStopped = () => {
    syncRows();
  };

  // Save the open cell before a tap on another one starts a new edit
  const handleGridClick = (e) => {
    if (!e.target.closest(".ag-cell-inline-editing")) {
      gridRef.current?.api?.stopEditing();
    }
  };

  const singleClickEdit = isMobile;

  const bill = calculateBill(state.rowData, state);
  const splitDivisor = evenSplitCount(
    state.people,
    toNumber(state.splitDivisor, 1)
  );
  const splitDivisorText =
    splitDivisor > 1
      ? `Split ${splitDivisor}-ways`
      : `Split ${splitDivisor}-way`;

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
      <div className="calculator-container">
        <div className="bill-header">
          <TextField
            id="billName"
            value={state.billName}
            variant="standard"
            label="Bill Name"
            onChange={handleBillNameChange}
            fullWidth
            margin="normal"
            InputLabelProps={{ shrink: true }}
            sx={{
              "& .MuiInputLabel-root": {
                fontSize: "1rem",
              },
              "& .MuiInputBase-input": {
                fontSize: "1rem",
              },
            }}
          />
          <PeopleSection
            people={state.people}
            onAdd={handleAddPeople}
            onRemove={handleRemovePerson}
          />
        </div>
        <div className="top-button-group">
          <Button
            variant="outlined"
            color="danger"
            startIcon={<ClearIcon />}
            onClick={clearData}
          >
            Clear All
          </Button>
          <Button
            variant="outlined"
            color="danger"
            startIcon={<DeleteIcon />}
            onClick={onRemoveSelected}
            aria-label="Delete selected rows"
          >
            Delete
          </Button>
        </div>
        <div className="flex-grow">
          <div
            style={gridStyle}
            className="ag-theme-alpine"
            onClickCapture={handleGridClick}
          >
            <AgGridReact
              ref={gridRef}
              rowData={state.rowData}
              getRowId={getRowId}
              columnDefs={columnDefs}
              defaultColDef={defaultColDef}
              domLayout={"autoHeight"}
              rowSelection="multiple"
              suppressRowClickSelection={true}
              animateRows={true}
              stopEditingWhenCellsLoseFocus={true}
              onCellEditingStopped={onCellEditingStopped}
              singleClickEdit={singleClickEdit}
            ></AgGridReact>
          </div>
        </div>
        <div className="bottom-button-group">
          <Button
            sx={{ mx: { xs: 0.5, sm: "2em" }, mt: "1em", whiteSpace: "nowrap" }}
            variant="standard"
            color="neutral"
            onClick={() => deselect()}
          >
            Unselect All
          </Button>
          <Button
            sx={{ mx: { xs: 0.5, sm: "2em" }, mt: "1em", whiteSpace: "nowrap" }}
            variant="contained"
            color="primary"
            startIcon={<AddIcon />}
            onClick={() => addItem(undefined)}
          >
            Add row
          </Button>
        </div>
        {isShared && (
          <SplitModeSection
            splitMode={state.splitMode}
            onChange={(splitMode) =>
              setState((prevState) => ({ ...prevState, splitMode }))
            }
          />
        )}
        {isShared && byItem && (
          <WhoHadWhat
            items={split.items}
            people={state.people}
            onChange={setSharedBy}
          />
        )}
        <div
          className={`options-results-container${isShared ? " has-owes" : ""}`}
        >
          <div className="options-container">
            <Button
              color="neutral"
              sx={{ minHeight: 44 }}
              aria-expanded={state.options}
              onClick={handleToggleOptions}
              startIcon={<TuneIcon />}
              endIcon={state.options ? <ExpandLessIcon /> : <ExpandMoreIcon />}
            >
              Options
            </Button>
            <Collapse in={state.options}>
              <div>
                <TextField
                  id="discount-percentage"
                  value={state.discountPercentage}
                  type="number"
                  variant="standard"
                  label="Discount percent"
                  InputProps={{
                    endAdornment: (
                      <InputAdornment position="end">%</InputAdornment>
                    ),
                  }}
                  inputProps={{
                    min: 0,
                    step: "1",
                  }}
                  onChange={handleDiscountPercentageChange}
                />
                <TaxSection
                  bill={state}
                  onTypeChange={(taxType) => updateTax(changeTaxType, taxType)}
                  onStateChange={(code) => updateTax(chooseState, code)}
                  onPercentageChange={(text) =>
                    updateTax(typeTaxPercentage, text)
                  }
                  onAmountChange={(text) => updateTax(typeTaxAmount, text)}
                  onRateDone={() => updateTax(rememberRate)}
                  onUseAverage={() => updateTax(restoreAverage)}
                />
                <div className="tip-percentage">
                  <FormControlLabel
                    control={
                      <Switch
                        checked={state.tipType === "percentage"}
                        onChange={(e) =>
                          setState((prevState) => ({
                            ...prevState,
                            tipType: e.target.checked
                              ? "percentage"
                              : "absolute",
                          }))
                        }
                        name="tipToggle"
                        color="primary"
                      />
                    }
                    label={state.tipType === "percentage" ? "Tip %" : "Tip $"}
                    labelPlacement="start"
                    sx={{ ml: "0px" }}
                  />
                  <TextField
                    id="tip"
                    value={state.tip}
                    type="number"
                    variant="standard"
                    label="Tip"
                    inputProps={{
                      min: 0,
                      step: "1",
                    }}
                    onChange={handleTipChange}
                  />
                </div>
                {state.people.length < 2 && (
                  <TextField
                    id="split-divisor"
                    value={state.splitDivisor}
                    type="number"
                    variant="standard"
                    label="People"
                    InputProps={{
                      endAdornment: (
                        <InputAdornment position="end">
                          {splitDivisorText}
                        </InputAdornment>
                      ),
                    }}
                    inputProps={{
                      min: 1,
                      step: "1",
                    }}
                    onChange={handleSplitDivisorChange}
                  />
                )}
              </div>
            </Collapse>
          </div>
          <div className="calculator-cost-breakdown">
            <Typography>Subtotal: ${bill.subtotal.toFixed(2)}</Typography>
            {bill.discount > 0 && (
              <Typography variant="body1">
                Discount: -${bill.discount.toFixed(2)}
              </Typography>
            )}
            {bill.discount > 0 && (
              <Typography>
                Discounted Subtotal: $
                {(bill.subtotal - bill.discount).toFixed(2)}
              </Typography>
            )}
            <Typography>
              {isTaxEstimated(state) ? "Tax, estimated" : "Tax"}: $
              {bill.tax.toFixed(2)}
            </Typography>
            <div>
              <Typography variant="body1">
                Tip: ${bill.tip.toFixed(2)}
                {state.tipType === "percentage" &&
                  ` (${toNumber(state.tip).toFixed(2)}%)`}
              </Typography>
            </div>
            <Typography>Total: ${bill.total.toFixed(2)}</Typography>
            {shares.length === 1 && (
              <Typography>
                Split {splitDivisor}-ways: ${shares[0].amount.toFixed(2)}
              </Typography>
            )}
            {shares.length > 1 && (
              <>
                <Typography>Split {splitDivisor}-ways:</Typography>
                {shares.map((share) => (
                  <Typography key={share.amount}>
                    {describeShare(share)}
                  </Typography>
                ))}
              </>
            )}
            <div>
              <IconButton
                color="neutral"
                sx={{ width: 44, height: 44 }}
                aria-label="Tip help"
                aria-expanded={showHelpText}
                onClick={toggleHelpText}
              >
                <LightbulbIcon />
              </IconButton>
              {showHelpText && (
                <Typography variant="body2" style={{ marginTop: "8px" }}>
                  The tip is applied to the subtotal before tax and excludes
                  discounts.
                </Typography>
              )}
            </div>
          </div>
        </div>
        {isShared && (
          <WhoOwesWhat
            shares={split.shares}
            total={bill.total}
            byItem={byItem}
            showItemCosts={state.showItemCosts}
            onShowItemCostsChange={(showItemCosts) =>
              setState((prevState) => ({ ...prevState, showItemCosts }))
            }
          />
        )}
        <div className="export-button-container">
          <Button
            variant="contained"
            color="primary"
            startIcon={<FileDownloadIcon />}
            onClick={handleExportPDF}
          >
            Export PDF
          </Button>
        </div>
      </div>
    </ThemeProvider>
  );
};

export default Calculator;
