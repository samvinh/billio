import { format } from "date-fns";
import {
  calculateSplitShares,
  describeShare,
  lineTotalCents,
  toNumber,
} from "./calculatorUtils";
import { breakable, whoOwesWhat } from "./billPdfOwes";
import { formatMoney } from "./money";

// Positive amounts as they've always printed, negative ones as -$5.00
const money = (dollars) =>
  dollars < 0 ? formatMoney(dollars) : `$${dollars.toFixed(2)}`;

// In the item table a minus sign mustn't wrap away from its amount
const moneyCell = (dollars) =>
  dollars < 0 ? { text: money(dollars), noWrap: true } : money(dollars);

// The quantity as entered, without float noise
const quantityText = (qty) =>
  String(Number((isNaN(qty) ? 0 : toNumber(qty)).toPrecision(15)));

// Rows listing who pays what, or none when the bill isn't split
const splitRows = (total, splitDivisor) => {
  if (splitDivisor <= 1) return [];
  const shares = calculateSplitShares(total, splitDivisor);
  return shares.map((share, index) => [
    index === 0 ? `Split ${splitDivisor}-ways` : "",
    shares.length === 1
      ? money(share.amount)
      : describeShare(share).replace("$-", "-$"),
  ]);
};

// Build the exported PDF's file name and contents. The amounts, tip included,
// are dollars from calculateBill; tipPercentage is only shown.
export const buildBillPdf = (bill, now) => {
  const {
    subtotal,
    discount,
    tax,
    taxEstimated,
    tip,
    fees,
    total,
    tipType,
    tipPercentage,
    rowData,
    billName,
    contributors,
  } = bill;
  const splitDivisor = toNumber(bill.splitDivisor, 1);
  // With two or more people, their own section replaces the split rows
  const owesSection = whoOwesWhat(bill);

  const formattedDate = format(now, "yyyy-MM-dd_HH-mm-ss");
  const cleanBillName = billName.replace(/[<>:"/\\|?*]/g, "-");
  const pdfFilename = `Bill_${cleanBillName}_${formattedDate}.pdf`;
  const exportDate = format(now, "yyyy-MM-dd HH:mm:ss");

  const docDefinition = {
    content: [
      { text: "BILL SUMMARY", style: "header" },
      { text: exportDate, alignment: "right", margin: [0, 0, 0, 10] },

      {
        columns: [
          {
            text: [
              { text: "From:\n", style: "subheader" },
              `${cleanBillName}\n`,
              "\n",
              "\n",
              "\n",
            ],
          },
          {
            text: [
              { text: "To:\n", style: "subheader" },
              breakable(contributors),
              "\n",
              "\n",
              "\n",
            ],
            alignment: "right",
          },
        ],
        margin: [0, 0, 0, 20],
      },
      {
        canvas: [
          { type: "line", x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 1 },
        ],
      },
      {
        table: {
          headerRows: 1,
          widths: ["*", "auto", "auto", "auto"],
          body: [
            [
              { text: "Item", style: "tableHeader" },
              { text: "Unit Price", style: "tableHeader" },
              { text: "Quantity", style: "tableHeader" },
              { text: "Item Total", style: "tableHeader" },
            ],
            ...rowData.map((item) => {
              const itemName = item.name
                ? item.name.toString()
                : "Unknown Item";
              const unitPrice = !isNaN(item.price)
                ? moneyCell(parseFloat(item.price))
                : "$0.00";
              const quantity = quantityText(item.qty);
              const itemTotal = moneyCell((lineTotalCents(item) ?? 0) / 100);
              return [breakable(itemName, 20, 16), unitPrice, quantity, itemTotal];
            }),
          ],
        },
        layout: "lightHorizontalLines",
        margin: [0, 10, 0, 20],
      },
      {
        canvas: [
          { type: "line", x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 1 },
        ],
      },
      {
        columns: [
          { width: "*", text: "" },
          {
            width: "auto",
            table: {
              body: [
                ["Subtotal", money(subtotal)],
                [
                  "Discount",
                  discount > 0 ? `-$${discount.toFixed(2)}` : money(discount),
                ],
                ["Discounted Subtotal", money(subtotal - discount)],
                [taxEstimated ? "Tax (estimated)" : "Tax", money(tax)],
                ...(fees ? [["Fees", money(fees)]] : []),
                [
                  "Tip",
                  tipType === "percentage"
                    ? `${money(tip)} (${tipPercentage.toFixed(2)}%)`
                    : money(tip),
                ],
                [
                  { text: "Total", bold: true },
                  { text: money(total), bold: true },
                ],
                ...(owesSection.length ? [] : splitRows(total, splitDivisor)),
              ],
            },
            layout: "noBorders",
          },
        ],
        margin: [0, 10, 0, 0],
      },
      ...owesSection,
    ],
    styles: {
      header: {
        fontSize: 20,
        bold: true,
        margin: [0, 0, 0, 10],
      },
      subheader: {
        fontSize: 12,
        bold: true,
        margin: [0, 5, 0, 5],
      },
      tableHeader: {
        bold: true,
        fontSize: 11,
        color: "black",
      },
    },
  };

  return { pdfFilename, docDefinition };
};
