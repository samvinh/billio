import React from "react";
import Button from "@mui/material/Button";
import FormControlLabel from "@mui/material/FormControlLabel";
import InputAdornment from "@mui/material/InputAdornment";
import Switch from "@mui/material/Switch";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { STATE_TAX_RATES } from "../../config/stateTaxRates";
import { canUseAverage, taxError, taxNote } from "../../utils/tax";

// Tax as a percentage or in dollars, and the state to estimate it from
const TaxSection = ({
  bill,
  onTypeChange,
  onStateChange,
  onPercentageChange,
  onAmountChange,
  onRateDone,
  onUseAverage,
}) => {
  const isPercentage = bill.taxType !== "absolute";
  const error = taxError(bill);
  const adornment = (position, text) => ({
    [`${position}Adornment`]: (
      <InputAdornment position={position}>{text}</InputAdornment>
    ),
  });

  return (
    <div>
      <FormControlLabel
        control={
          <Switch
            checked={isPercentage}
            onChange={(e) =>
              onTypeChange(e.target.checked ? "percentage" : "absolute")
            }
            name="taxToggle"
            color="primary"
          />
        }
        label={isPercentage ? "Tax %" : "Tax $"}
        labelPlacement="start"
        sx={{ ml: "0px" }}
      />
      {isPercentage && (
        <TextField
          id="tax-state"
          select
          fullWidth
          value={bill.taxState}
          variant="standard"
          label="State"
          SelectProps={{ native: true }}
          InputLabelProps={{ shrink: true }}
          // 16px or more, so iOS doesn't zoom in
          sx={{ "& .MuiInputBase-input": { fontSize: "1rem" } }}
          onChange={(e) => onStateChange(e.target.value)}
        >
          <option value="" aria-label="No state" />
          {Object.entries(STATE_TAX_RATES).map(([code, { name }]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </TextField>
      )}
      <TextField
        id={isPercentage ? "tax-percentage" : "tax-amount"}
        key={bill.taxType}
        value={isPercentage ? bill.taxPercentage : bill.taxAmount}
        type="number"
        fullWidth
        variant="standard"
        label={isPercentage ? "Tax percent" : "Tax amount"}
        error={Boolean(error)}
        InputProps={
          isPercentage ? adornment("end", "%") : adornment("start", "$")
        }
        inputProps={{
          min: 0,
          max: isPercentage ? 100 : undefined,
          step: isPercentage ? "1" : "0.01",
          inputMode: "decimal",
        }}
        onChange={(e) =>
          (isPercentage ? onPercentageChange : onAmountChange)(e.target.value)
        }
        onBlur={isPercentage ? onRateDone : undefined}
        onKeyDown={(e) => {
          if (isPercentage && e.key === "Enter") onRateDone();
        }}
      />
      <Typography variant="body2" color="error" aria-live="polite">
        {error}
      </Typography>
      <Typography variant="body2" color="text.secondary">
        {taxNote(bill)}
      </Typography>
      {canUseAverage(bill) && (
        <Button
          color="neutral"
          sx={{ minHeight: 44 }}
          // Keeps the field focused, so the button can't move under the tap
          onMouseDown={(e) => e.preventDefault()}
          onClick={onUseAverage}
        >
          Use average
        </Button>
      )}
    </div>
  );
};

export default TaxSection;
