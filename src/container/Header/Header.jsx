import React from "react";
import Button from "@mui/material/Button";
import "./Header.css";

// The brand, Clear all and the bill's name
const Header = ({ billName, onBillNameChange, onClear }) => (
  <header className="app-header">
    <div className="column header-container">
      <div className="brand-row">
        <h1 className="brand">
          <img
            src={`${process.env.PUBLIC_URL}/billio-logo-symbol.png`}
            alt=""
            width="36"
            height="36"
          />
          Billio
        </h1>
        <Button className="clear-all" color="inherit" onClick={onClear}>
          Clear all
        </Button>
      </div>
      <label className="visually-hidden" htmlFor="billName">
        Bill name
      </label>
      <input
        id="billName"
        className="bill-name"
        value={billName}
        placeholder="Bill name"
        autoComplete="off"
        enterKeyHint="done"
        onChange={onBillNameChange}
      />
    </div>
  </header>
);

export default Header;
