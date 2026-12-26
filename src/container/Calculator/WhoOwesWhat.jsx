import React, { useState } from "react";
import ButtonBase from "@mui/material/ButtonBase";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import Typography from "@mui/material/Typography";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import { formatMoney } from "../../utils/money";
import { sumDollars } from "../../utils/splitView";

const Line = ({ label, amount, ...props }) => (
  <div className="money-line">
    <Typography component="span" {...props}>
      {label}
    </Typography>
    <Typography component="span" {...props}>
      {formatMoney(amount)}
    </Typography>
  </div>
);

// A person's items and their share of each
const Items = ({ items }) =>
  items.length === 0 ? (
    <Typography variant="body2" color="text.secondary">
      No items
    </Typography>
  ) : (
    items.map((item) => (
      <Line
        key={item.rowId}
        variant="body2"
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
  total,
  byItem,
  showItemCosts,
  onShowItemCostsChange,
}) => {
  const [openId, setOpenId] = useState(null);

  return (
    <section
      className="split-section owes-section"
      aria-labelledby="owes-label"
    >
      <Typography id="owes-label" component="h2" color="text.secondary">
        Who owes what
      </Typography>
      {byItem && (
        <FormControlLabel
          control={
            <Switch
              checked={showItemCosts}
              onChange={(e) => onShowItemCostsChange(e.target.checked)}
            />
          }
          label="Show item costs"
          sx={{ minHeight: 44 }}
        />
      )}
      <ul className="split-list">
        {shares.map((share) => {
          const open = byItem && openId === share.id;
          const summary = (
            <>
              <Typography component="span" className="owes-name">
                {share.name}
              </Typography>
              <Typography component="span" className="owes-total">
                {formatMoney(share.total)}
              </Typography>
            </>
          );

          return (
            <li key={share.id} className="owes-person">
              {byItem ? (
                <ButtonBase
                  className="owes-row"
                  aria-expanded={open}
                  onClick={() => setOpenId(open ? null : share.id)}
                >
                  {summary}
                  {open ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                </ButtonBase>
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
                      <Line label="Discount" amount={-share.discount} />
                      <Line label="Tax" amount={share.tax} />
                      <Line label="Tip" amount={share.tip} />
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <Line label="Bill total" amount={total} fontWeight={500} />
      <Typography variant="body2" color="text.secondary" align="right">
        Shares add up to{" "}
        {formatMoney(sumDollars(shares.map((share) => share.total)))}
      </Typography>
    </section>
  );
};

export default WhoOwesWhat;
