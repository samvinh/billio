# Billio

Use Billio when a shared bill needs splitting: add the items or scan the receipt, choose who had what, and see what each person owes, tax and tip included. It's free, needs no account and works in your phone's browser at **[billio.samvinh.com](https://billio.samvinh.com)**.

![Three phone screens from Billio showing a Friday dinner for Maya, Leo and Priya: the list of items and prices, the buttons for choosing who had each item, and what each person owes, with Priya's share broken down. The estimated total is $88.29.](docs/preview.png)

## The bill

Add what you bought, then tax, tip, fees and any discount.

- **Quick typing:** Return goes from name to price, then "Next item" starts the next one.
- **Scan receipt:** take or pick a photo, then check the items, tax, tip, fees and discount it finds before adding them. It can misread. The photo is read on your device, not uploaded, and the first scan downloads about 12 MB.
- **Paste receipt:** do the same with a receipt's text, such as text copied from a photo on an iPhone.
- **Even split:** divide the total by a number of people, or add their names.
- **By item:** with two or more names, pick who had what, including shared items.
- **Who owes what:** show item costs under each name, or tap a person to see their share of tax and tip.
- **Tip and discount:** tip in percent or dollars, with the dollar amount on each percentage button, and take a percentage off.
- **Tax:** type a percent or the exact amount, or estimate it from a US state.
- **Fees:** add a fee in dollars. By item, it's split by what each person ordered.
- **Saved bills:** open, copy or delete them under "Bills". They're kept only in that browser, and Safari can remove them if you don't visit for a while. Adding Billio to your Home Screen helps, though the Home Screen version keeps its own bills, separate from Safari's.
- **Text the split:** share what each person owes, with a link that opens an editable copy of the bill. The bill is inside the link, after the `#`, so it isn't sent to the site's host or stored online by Billio. Anyone with the link can read it, names included. Send a new one after changes. A very large bill goes without a link.
- **PDF:** share it from your phone or download it on a computer. By item, it starts with a summary, then each person's items and the full bill.

State rates are averages of state and local sales tax as of July 2026, so the tax where you are can differ. A total that uses one is marked as estimated.

## How it's made

React 18 with Material UI, AG Grid for the item list and pdfmake for the PDF, built with Create React App. Receipt photos are read with PaddleOCR models running on ONNX Runtime Web. Those files are in `public/reader/`, with credits in [NOTICE.txt](public/reader/NOTICE.txt).

- **Phone first.** The layout and controls are designed around a small screen and a thumb.
- **Private.** Bills are saved in your browser's local storage, and photos are read and PDFs made on your device. A bill only leaves your device when you share it.
- **No extras in the code.** I haven't added ads, analytics or web fonts to the code.
- **Tested.** Jest and React Testing Library check the math and the screens.

## Run it locally

You need Node.js and npm. From the project folder:

```bash
npm install
npm start
```

Then open <http://localhost:3000>. To run the tests or make a production build in `build/`:

```bash
npm test
npm run build
```

## What's where

| Path | What it is |
| --- | --- |
| `src/container/` | The header and the calculator screen |
| `src/utils/` | Bill math, splitting, saving, links, receipt reading and the PDF |
| `src/config/` | The item list's columns and the state tax rates |
| `src/handlers/` | Adding, removing and clearing items |
| `src/themes/` | Colors and the Material UI theme |
| `public/` | The page, icons and web app manifest |
| `public/reader/` | The files that read receipt photos |
| `scripts/` | Copies the reader's engine into `public/reader/` before a start or build |
| `docs/` | The picture above |

## Before you pay

Billio's totals are estimates, so check them against the real receipt.

## Say hello

Email me at [contact@samvinh.com](mailto:contact@samvinh.com), or see what I'm working on [on GitHub](https://github.com/samvinh).

## License

© 2024 Sam Vinh. Billio is open source under the [MIT license](LICENSE.txt).
