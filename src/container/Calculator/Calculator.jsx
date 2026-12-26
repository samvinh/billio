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
} from "../../handlers/handlers";

import {
  getRowData,
  calculateSubtotal,
  calculateDiscount,
  calculateTax,
  calculateTotal,
  calculateSplitShares,
  describeShare,
  calculatePercentageTip,
  emptyBill,
  parseNumberInput,
  toNumber,
  parseSavedRows,
} from "../../utils/calculatorUtils";
import { buildBillPdf } from "../../utils/billPdf";
import { loadPdfMake } from "../../utils/loadPdfMake";
import { readItem, writeItem } from "../../utils/storage";

const Calculator = () => {
  const exportingRef = useRef(false);

  const handleExportPDF = async () => {
    if (exportingRef.current) return; // ignore double taps
    exportingRef.current = true;

    // Build before waiting, so the PDF shows the bill as it was when tapped
    const { pdfFilename, docDefinition } = buildBillPdf(state, new Date());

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

  const [state, setState] = useState({ ...emptyBill, options: false });

  const gridRef = useRef();

  const calculateAll = useCallback(() => {
    if (!gridRef.current) return;

    const api = gridRef.current.api;
    const rowData = getRowData(api);
    const subtotal = calculateSubtotal(rowData);
    const discount = calculateDiscount(subtotal, state.discountPercentage);
    const tax = calculateTax(subtotal, discount, state.taxPercentage);

    let tip = 0;
    if (state.tipType === "percentage") {
      tip = calculatePercentageTip(subtotal, toNumber(state.tip));
    } else {
      tip = toNumber(state.tip);
    }

    const total = calculateTotal(subtotal, discount, tax, tip);

    setState((prevState) => ({
      ...prevState,
      rowData,
      subtotal,
      discount,
      tax,
      total,
    }));

    writeItem("rowData", JSON.stringify(rowData));
  }, [
    state.discountPercentage,
    state.taxPercentage,
    state.tip,
    state.tipType,
  ]);

  useEffect(() => {
    const billName = readItem("billName") || "";
    const contributors = readItem("contributors") || "";
    const rowData = parseSavedRows(readItem("rowData"));
    const discountPercentage = toNumber(readItem("discountPercentage"));
    const taxPercentage = toNumber(readItem("taxPercentage"));
    const tip = toNumber(readItem("tip"));
    const splitDivisor = toNumber(readItem("splitDivisor"), 1);
    const tipType =
      readItem("tipType") === "percentage" ? "percentage" : "absolute";

    setState((prevState) => ({
      ...prevState,
      billName,
      contributors,
      rowData,
      discountPercentage,
      taxPercentage,
      tip,
      splitDivisor,
      tipType,
    }));
  }, []);

  useEffect(() => {
    writeItem("billName", state.billName);
    writeItem("contributors", state.contributors);
    writeItem("rowData", JSON.stringify(state.rowData));
  }, [state.billName, state.contributors, state.rowData]);

  useEffect(() => {
    writeItem("tipType", state.tipType);
    writeItem("discountPercentage", state.discountPercentage);
    writeItem("taxPercentage", state.taxPercentage);
    writeItem("tip", state.tip);
    writeItem("splitDivisor", state.splitDivisor);

    if (state.rowData.length > 0) {
      calculateAll();
    }
  }, [
    state.rowData.length,
    state.taxPercentage,
    state.discountPercentage,
    state.tip,
    state.tipType,
    state.splitDivisor,
    calculateAll,
  ]);

  const handleBillNameChange = (e) =>
    setState((prevState) => ({ ...prevState, billName: e.target.value }));

  const handleContributorsChange = (e) =>
    setState((prevState) => ({ ...prevState, contributors: e.target.value }));

  const handleToggleOptions = () =>
    setState((prevState) => ({ ...prevState, options: !prevState.options }));

  const handleTaxPercentageChange = (e) =>
    setState((prevState) => ({
      ...prevState,
      taxPercentage: parseNumberInput(e.target.value),
    }));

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

  const addItem = handleAddItem(gridRef, calculateAll);
  const clearData = handleClearData(gridRef, (newState) => {
    setState((prevState) => ({ ...prevState, ...newState }));
  });
  const deselect = handleDeselectAll(gridRef);

  const onRemoveSelected = handleRemoveSelected(gridRef, calculateAll);

  const onCellEditingStopped = () => {
    calculateAll();
  };

  // Save the open cell before a tap on another one starts a new edit
  const handleGridClick = (e) => {
    if (!e.target.closest(".ag-cell-inline-editing")) {
      gridRef.current?.api?.stopEditing();
    }
  };

  const singleClickEdit = isMobile;

  const tip = toNumber(state.tip);
  const splitDivisor = toNumber(state.splitDivisor, 1);
  const splitDivisorText =
    splitDivisor > 1
      ? `Split ${splitDivisor}-ways`
      : `Split ${splitDivisor}-way`;
  const shares =
    splitDivisor > 1 ? calculateSplitShares(state.total, splitDivisor) : [];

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
          <TextField
            id="contributors"
            value={state.contributors}
            variant="outlined"
            label="Contributors"
            onChange={handleContributorsChange}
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
        <div className="options-results-container">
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
                <TextField
                  id="tax-percentage"
                  value={state.taxPercentage}
                  type="number"
                  variant="standard"
                  label="Tax percent"
                  InputProps={{
                    endAdornment: (
                      <InputAdornment position="end">%</InputAdornment>
                    ),
                  }}
                  inputProps={{
                    min: 0,
                    step: "1",
                  }}
                  onChange={handleTaxPercentageChange}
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
              </div>
            </Collapse>
          </div>
          <div className="calculator-cost-breakdown">
            <Typography>Subtotal: ${state.subtotal.toFixed(2)}</Typography>
            {state.discount > 0 && (
              <Typography variant="body1">
                Discount: -${state.discount.toFixed(2)}
              </Typography>
            )}
            {state.discount > 0 && (
              <Typography>
                Discounted Subtotal: $
                {(state.subtotal - state.discount).toFixed(2)}
              </Typography>
            )}
            <Typography>Tax: ${state.tax.toFixed(2)}</Typography>
            <div>
              {state.tipType === "percentage" ? (
                <Typography variant="body1">
                  Tip: $
                  {calculatePercentageTip(state.subtotal, tip).toFixed(2)}{" "}
                  ({tip.toFixed(2)}%)
                </Typography>
              ) : (
                <Typography variant="body1">
                  Tip: ${tip.toFixed(2)}
                </Typography>
              )}
            </div>
            <Typography>Total: ${state.total.toFixed(2)}</Typography>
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
