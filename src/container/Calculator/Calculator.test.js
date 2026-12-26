import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import Calculator from "./Calculator";
import { loadPdfMake } from "../../utils/loadPdfMake";

jest.mock("../../utils/loadPdfMake", () => ({ loadPdfMake: jest.fn() }));

const rows = [
  { id: "a", qty: 1, name: "Pizza", price: 10 },
  { id: "b", qty: 2, name: "Tea", price: 3 },
];

// A line of the totals, label and amount together
const total = (label) =>
  [...document.querySelectorAll(".totals .money-line")]
    .map((line) => line.textContent)
    .find((text) => text.startsWith(`${label}$`));

beforeEach(() => {
  window.localStorage.clear();
  loadPdfMake.mockReset();
  loadPdfMake.mockResolvedValue({});
});

afterEach(() => jest.restoreAllMocks());

const save = (values) =>
  Object.entries(values).forEach(([key, value]) =>
    window.localStorage.setItem(key, value)
  );

test.each(["not json", "null", "{}", "[null, 5]"])(
  "starts with an empty bill when the saved rows are %p",
  (rowData) => {
    save({ rowData, tipType: "bogus" });
    render(<Calculator />);
    expect(total("Subtotal")).toBe("Subtotal$0.00");
    expect(total("Tip")).toBe("Tip$0.00");
  }
);

test("loads a saved bill without wiping it", async () => {
  save({ rowData: JSON.stringify(rows), tip: "25", tipType: "percentage" });
  render(<Calculator />);
  await waitFor(() => expect(total("Total")).toBe("Total$20.00"));
  expect(JSON.parse(window.localStorage.getItem("rowData"))).toEqual(rows);
});

test("keeps working when storage is blocked", () => {
  ["getItem", "setItem"].forEach((method) =>
    jest.spyOn(Storage.prototype, method).mockImplementation(() => {
      throw new Error("blocked");
    })
  );
  render(<Calculator />);
  expect(total("Total")).toBe("Total$0.00");
});

test("deletes ticked rows only after confirming", async () => {
  save({ rowData: JSON.stringify(rows) });
  const confirm = jest.spyOn(window, "confirm").mockReturnValue(false);
  render(<Calculator />);
  await waitFor(() => expect(total("Total")).toBe("Total$16.00"));
  const tap = (name) =>
    fireEvent.click(screen.getByRole("button", { name }));
  // The grid reports a tick a moment later, so wait for the button to say so
  const remove = async (count) =>
    fireEvent.click(
      await screen.findByRole("button", { name: `Delete ${count}` })
    );

  // With nothing ticked there's no Delete button, only Done
  tap("Select");
  expect(screen.queryByRole("button", { name: /^Delete/ })).toBeNull();
  expect(screen.getByRole("button", { name: "Done" })).toBeTruthy();
  expect(confirm).not.toHaveBeenCalled();

  const tick = async (index) => {
    const boxes = await screen.findAllByRole("checkbox", { name: /row/i });
    fireEvent.click(boxes[index]);
  };

  await tick(0);
  await remove(1);
  expect(confirm).toHaveBeenLastCalledWith("Delete 1 selected row?");
  expect(total("Total")).toBe("Total$16.00");

  await tick(1);
  confirm.mockReturnValue(true);
  await remove(2);
  expect(confirm).toHaveBeenLastCalledWith("Delete 2 selected rows?");
  await waitFor(() => expect(total("Total")).toBe("Total$0.00"));
  expect(window.localStorage.getItem("rowData")).toBe("[]");
});

test("exports once, from the bill as it was when tapped", async () => {
  save({ billName: "Lunch" });
  let finishLoading;
  loadPdfMake.mockReturnValue(
    new Promise((resolve) => (finishLoading = resolve))
  );
  const download = jest.fn();
  const createPdf = jest.fn(() => ({ download }));
  render(<Calculator />);
  const button = screen.getByRole("button", { name: "Export PDF" });

  fireEvent.click(button);
  fireEvent.click(button);
  fireEvent.change(screen.getByLabelText("Bill name"), {
    target: { value: "Dinner" },
  });
  await act(async () => finishLoading({ createPdf }));

  expect(createPdf).toHaveBeenCalledTimes(1);
  expect(download).toHaveBeenCalledWith(
    expect.stringMatching(
      /^Lunch - \w{3} \d+, \d{4} - \d+\.\d\d [AP]M - \$0\.00\.pdf$/
    )
  );
});

test("says so when the PDF can't be loaded, then lets the user retry", async () => {
  const alert = jest.spyOn(window, "alert").mockImplementation(() => {});
  loadPdfMake.mockRejectedValueOnce(new Error("offline"));
  const download = jest.fn();
  loadPdfMake.mockResolvedValue({ createPdf: () => ({ download }) });
  render(<Calculator />);
  const button = screen.getByRole("button", { name: "Export PDF" });

  await act(async () => fireEvent.click(button));
  expect(alert).toHaveBeenCalledWith(expect.stringMatching(/connection/));

  await act(async () => fireEvent.click(button));
  expect(download).toHaveBeenCalledTimes(1);
});
