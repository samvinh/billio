import { format } from "date-fns";
import {
  calculatePercentageTip,
  calculateSplitShares,
  describeShare,
  toNumber,
} from "./calculatorUtils";

// Rows listing who pays what, or none when the bill isn't split
const splitRows = (total, splitDivisor) => {
  if (splitDivisor <= 1) return [];
  const shares = calculateSplitShares(total, splitDivisor);
  return shares.map((share, index) => [
    index === 0 ? `Split ${splitDivisor}-ways` : "",
    shares.length === 1 ? `$${share.amount.toFixed(2)}` : describeShare(share),
  ]);
};

// Build the exported PDF's file name and contents
export const buildBillPdf = (bill, now) => {
  const {
    subtotal,
    discount,
    tax,
    total,
    tipType,
    rowData,
    billName,
    contributors,
  } = bill;
  const tip = toNumber(bill.tip);
  const splitDivisor = toNumber(bill.splitDivisor, 1);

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
              `${contributors}`,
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
                ? `$${parseFloat(item.price).toFixed(2)}`
                : "$0.00";
              const quantity = !isNaN(item.qty)
                ? parseFloat(item.qty).toFixed(0)
                : "0";
              const itemTotal = !isNaN(item.price * item.qty)
                ? `$${(item.price * item.qty).toFixed(2)}`
                : "$0.00";
              return [itemName, unitPrice, quantity, itemTotal];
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
                ["Subtotal", `$${subtotal.toFixed(2)}`],
                [
                  "Discount",
                  discount > 0
                    ? `-$${discount.toFixed(2)}`
                    : `$${discount.toFixed(2)}`,
                ],
                [
                  "Discounted Subtotal",
                  `$${(subtotal - discount).toFixed(2)}`,
                ],
                ["Tax", `$${tax.toFixed(2)}`],
                [
                  "Tip",
                  tipType === "percentage"
                    ? `$${calculatePercentageTip(subtotal, tip).toFixed(
                        2
                      )} (${tip.toFixed(2)}%)`
                    : `$${tip.toFixed(2)}`,
                ],
                [
                  { text: "Total", bold: true },
                  { text: `$${total.toFixed(2)}`, bold: true },
                ],
                ...splitRows(total, splitDivisor),
              ],
            },
            layout: "noBorders",
          },
        ],
        margin: [0, 10, 0, 0],
      },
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
