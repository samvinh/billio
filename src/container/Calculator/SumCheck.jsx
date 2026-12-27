import React from "react";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import InfoIcon from "@mui/icons-material/InfoOutlined";
import { formatMoney } from "../../utils/money";

const Amount = ({ cents }) => <strong>{formatMoney(cents / 100)}</strong>;

// How the lines, tax, tip and discount compare with the receipt's total. It
// helps while correcting, and never says that all is right.
const SumCheck = ({ draft, values }) => {
  const { sumCents } = values;
  const difference = draft.total === null ? null : sumCents - draft.total;
  const itemCents = values.lines.reduce((sum, line) => sum + line.cents, 0);
  // A check mark only when the reader had no doubts either
  const ticked = difference === 0 && draft.problems.length === 0;
  const Icon = ticked ? CheckCircleIcon : InfoIcon;

  return (
    <div className="sum-check" role="status">
      <Icon
        aria-hidden="true"
        fontSize="small"
        className={ticked ? "is-ticked" : undefined}
      />
      <div>
        {difference === null && (
          <p>
            No total was found on the receipt. This comes to{" "}
            <Amount cents={sumCents} />.
          </p>
        )}
        {difference === 0 && (
          <p>
            Matches the receipt's total: <Amount cents={sumCents} />
          </p>
        )}
        {Boolean(difference) && (
          <>
            <p>
              Items come to <Amount cents={sumCents} />, but the receipt says{" "}
              <Amount cents={draft.total} />
            </p>
            <p className="sum-detail">
              {formatMoney(Math.abs(difference) / 100)}{" "}
              {difference > 0 ? "more" : "less"} than the receipt
              {(values.tax || values.tip || values.discount || values.fees) &&
                `, counting tax, ${
                  values.fees ? "fees, " : ""
                }tip and discount`}
              .
            </p>
          </>
        )}
        {/* Helps to find which part is off */}
        {difference !== 0 &&
          draft.subtotal !== null &&
          // Some receipts count their fees in the subtotal
          draft.subtotal !== itemCents &&
          draft.subtotal !== itemCents + (values.fees || 0) && (
            <p className="sum-detail is-hint">
              The lines add to {formatMoney(itemCents / 100)}; the receipt's
              subtotal is {formatMoney(draft.subtotal / 100)}.
            </p>
          )}
      </div>
    </div>
  );
};

export default SumCheck;
