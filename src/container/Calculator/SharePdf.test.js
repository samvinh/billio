import { act, fireEvent, render, screen } from "@testing-library/react";
import Calculator from "./Calculator";
import { loadPdfMake } from "../../utils/loadPdfMake";

jest.mock("../../utils/loadPdfMake", () => ({ loadPdfMake: jest.fn() }));

const matchMedia = window.matchMedia;
let download;
let finishShare;

beforeEach(() => {
  window.localStorage.clear();
  window.localStorage.setItem("billName", "Lunch");
  download = jest.fn();
  loadPdfMake.mockResolvedValue({
    createPdf: () => ({ getBlob: (done) => done(new Blob()), download }),
  });
  Object.assign(navigator, {
    canShare: () => true,
    share: jest.fn(() => new Promise((resolve) => (finishShare = resolve))),
  });
});
afterEach(() => {
  delete navigator.share;
  delete navigator.canShare;
  window.matchMedia = matchMedia;
});

const pointer = (coarse) => {
  window.matchMedia = (query) => ({
    matches: coarse && query === "(pointer: coarse)",
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
  });
};
const button = (name) => screen.getByRole("button", { name });

test("shares from a touch device, ignoring double taps", async () => {
  pointer(true);
  render(<Calculator />);
  await act(async () => fireEvent.click(button("Share PDF")));
  await act(async () => fireEvent.click(button("Share PDF")));
  expect(navigator.share).toHaveBeenCalledTimes(1);
  expect(navigator.share.mock.calls[0][0].files[0].name).toMatch(/^Lunch - /);
  await act(async () => finishShare());
  await act(async () => fireEvent.click(button("Share PDF")));
  expect(navigator.share).toHaveBeenCalledTimes(2);
  expect(download).not.toHaveBeenCalled();
});

test("downloads with a mouse, even where files can be shared", async () => {
  pointer(false);
  render(<Calculator />);
  await act(async () => fireEvent.click(button("Export PDF")));
  expect(download).toHaveBeenCalledWith(expect.stringMatching(/^Lunch - /));
  expect(navigator.share).not.toHaveBeenCalled();
});

test("says Export PDF on a touch device that can't share files", () => {
  pointer(true);
  navigator.canShare = () => false;
  render(<Calculator />);
  button("Export PDF");
});
