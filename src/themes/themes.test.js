import fs from "fs";
import { colors, darkColors, rootStyles } from "./themes";

const html = fs.readFileSync("public/index.html", "utf8");
const themeColor = (scheme) =>
  html.match(
    new RegExp(`content="(#\\w+)" media="\\(prefers-color-scheme: ${scheme}`)
  )[1];

test("dark mode only changes colours that light mode has", () => {
  Object.keys(darkColors).forEach((name) => expect(colors).toHaveProperty(name));
  const dark = rootStyles["@media (prefers-color-scheme: dark)"][":root"];
  expect(dark["--on-selected"]).toBe(darkColors.onSelected);
});

// The page repeats two colours, to have them before the app loads
test("index.html agrees with the theme", () => {
  expect(themeColor("light")).toBe(colors.deep);
  expect(themeColor("dark")).toBe(darkColors.deep);
  expect(html).toContain(`background: ${darkColors.page};`);
});
