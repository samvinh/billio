// What the split-the-bill screens show, worked out from the rows and people
import { calculateSplitShares, lineTotalCents } from "./calculatorUtils";
import { splitByItem } from "./itemSplit";
import { nearestCents, sum } from "./money";

// Who a row is for, in people order. [] means everyone, which is also what it
// is when every person is listed. IDs matching nobody are ignored.
export const selectedSharers = (sharedBy, people) => {
  const ids = Array.isArray(sharedBy) ? sharedBy : [];
  const listed = people.map((p) => p.id).filter((id) => ids.includes(id));
  return listed.length === people.length ? [] : listed;
};

// The new sharedBy after a person's button is tapped
export const toggleSharer = (sharedBy, people, personId) => {
  const selected = selectedSharers(sharedBy, people);
  const next = selected.includes(personId)
    ? selected.filter((id) => id !== personId)
    : [...selected, personId];
  return selectedSharers(next, people);
};

// The rows worth choosing people for, so not blank new rows
export const listItems = (rowData, people) =>
  rowData.reduce((items, row) => {
    const cents = lineTotalCents(row);
    const name = String(row.name ?? "").trim();
    if (cents === null || (!name && cents === 0)) return items;
    return [
      ...items,
      {
        id: row.id,
        name: name || "Unnamed item",
        cents,
        sharedBy: selectedSharers(row.sharedBy, people),
      },
    ];
  }, []);

// An even split per person. Any extra cents go to the first people.
export const splitEvenly = (total, people) => {
  const amounts = calculateSplitShares(total, people.length).flatMap(
    (share) => Array(share.people).fill(share.amount)
  );
  return people.map(({ id, name }, i) => ({ id, name, total: amounts[i] }));
};

// The items to choose from and what each person owes
export const summarizeSplit = ({ rowData, people, bill, splitMode }) => {
  if (splitMode !== "item") {
    return { items: [], shares: splitEvenly(bill.total, people) };
  }

  const items = listItems(rowData, people);
  const names = new Map(items.map((item) => [item.id, item.name]));
  const shares = splitByItem({ rowData, people, bill }).map((share) => ({
    ...share,
    items: share.items
      .filter((item) => names.has(item.rowId))
      .map((item) => ({ ...item, name: names.get(item.rowId) })),
  }));
  return { items, shares };
};

// Add dollar amounts in whole cents
export const sumDollars = (amounts) =>
  sum(amounts.map(nearestCents)) / 100;
