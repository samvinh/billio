import { createTheme } from "@mui/material/styles";

// Every colour of the redesign. Stylesheets use them as the CSS variables below.
export const colors = {
  ink: "#12201a",
  inkSoft: "#3d4a43",
  page: "#eef2f0",
  surface: "#ffffff",
  edge: "#7d8a83",
  boxEdge: "#aab6b0",
  line: "#d3dbd7", // between parts of a card
  track: "#dfe7e3", // behind the split choices
  teal: "#2ed2bd",
  deep: "#1c3029",
  focus: "#0a5a4f",
  switchOn: "#0a7a6b",
  danger: "#9b1c1c",
  onDark: "#ffffff",
  onDarkSoft: "#d4e3dd",
  onDarkFaint: "#b4c7bf", // placeholder
  onDarkLine: "#6f8a80",
};

const kebab = (name) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

export const cssVariables = Object.fromEntries(
  Object.entries(colors).map(([name, value]) => [`--${kebab(name)}`, value])
);

const theme = createTheme({
  palette: {
    primary: {
      main: colors.teal,
      contrastText: colors.ink,
    },
    text: {
      primary: colors.ink,
      secondary: colors.inkSoft,
    },
  },
  typography: {
    fontFamily: 'Roboto, -apple-system, "Helvetica Neue", Arial, sans-serif',
  },
});

export default theme;
