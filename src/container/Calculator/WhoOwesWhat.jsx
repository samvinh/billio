import React, { useState } from "react";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import { formatMoney } from "../../utils/money";
import { sumDollars } from "../../utils/splitView";

const Line = ({ label, amount }) => (
  <div className="money-line">
    <span>{label}</span>
    <span>{formatMoney(amount)}</span>
  </div>
);

// A person's items and their share of each
const Items = ({ items }) =>
  items.length === 0 ? (
    <p className="note">No items</p>
  ) : (
    items.map((item) => (
      <Line
        key={item.rowId}
        label={
          <>
            {item.name}
            {item.sharedWith > 1 && (
              <span className="share-fraction"> 1/{item.sharedWith}</span>
            )}
          </>
        }
        amount={item.amount}
      />
    ))
  );

// What each person pays. By item, a row opens to show how it adds up.
const WhoOwesWhat = ({
  shares,
  byItem,
  showItemCosts,
  onShowItemCostsChange,
  textSplit,
}) => {
  const [openId, setOpenId] = useState(null);
  // Everyone's breakdown has the same lines
  const discounted = shares.some((share) => share.discount !== 0);
  const hasFees = shares.some((share) => share.fees !== 0);

  return (
    <section className="card owes-section" aria-labelledby="owes-label">
      <h2 id="owes-label" className="card-title">
        Who owes what
      </h2>
      {byItem && (
        <FormControlLabel
          className="owes-switch"
          control={
            <Switch
              checked={showItemCosts}
              onChange={(e) => onShowItemCostsChange(e.target.checked)}
            />
          }
          label="Show item costs"
          labelPlacement="start"
        />
      )}
      <ul className="split-list owes-list">
        {shares.map((share) => {
          const open = byItem && openId === share.id;
          const summary = (
            <>
              <span className="owes-name">{share.name}</span>
              <span className="owes-total">{formatMoney(share.total)}</span>
            </>
          );

          return (
            <li key={share.id} className="owes-person">
              {byItem ? (
                <button
                  type="button"
                  className="owes-row"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : share.id)}
                >
                  {summary}
                  <span className="chevron" aria-hidden="true" />
                </button>
              ) : (
                <div className="owes-row">{summary}</div>
              )}
              {byItem && (showItemCosts || open) && (
                <div className="owes-details">
                  {showItemCosts && <Items items={share.items} />}
                  {showItemCosts && open && <hr />}
                  {open && (
                    <>
                      <Line label="Items" amount={share.subtotal} />
                      {discounted && (
                        <Line label="Discount" amount={-share.discount} />
                      )}
                      <Line label="Tax" amount={share.tax} />
                      {hasFees && <Line label="Fees" amount={share.fees} />}
                      <Line label="Tip" amount={share.tip} />
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <div className="money-line shares-sum">
        <span>Shares add up to </span>
        <span>
          {formatMoney(sumDollars(shares.map((share) => share.total)))}
        </span>
      </div>
      {textSplit}
    </section>
  );
};

export default WhoOwesWhat;
