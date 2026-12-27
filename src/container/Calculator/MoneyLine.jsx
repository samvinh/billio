import React from "react";
import { formatMoney } from "../../utils/money";

// A label, which wraps, and its amount
const MoneyLine = ({ label, amount, className }) => (
  <div className={className ? `money-line ${className}` : "money-line"}>
    <span>{label}</span>
    <span>{formatMoney(amount)}</span>
  </div>
);

export default MoneyLine;
